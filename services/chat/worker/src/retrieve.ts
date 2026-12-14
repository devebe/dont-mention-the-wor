import { aiFailure, ChatError, type Env, type GraphLink, type GraphNode, type Hit } from "./types";

/**
 * Hybrid retrieval: vector search finds the passages closest to the question (in any language,
 * thanks to the multilingual embedding model); the knowledge graph then adds what each hit is
 * connected to (the article a paragraph belongs to, rulings that cite an article, ...).
 */

/** Relationships worth following from a hit, per docs/domain/relationship-model.md §3. */
export const FOLLOW = [
  "CONTAINS", // paragraph ↔ article, so a lid comes with its article and vice versa
  "HAS_PASSAGE", // a passage of a ruling comes with its ruling (court, date, summary)
  "REFERS_TO",
  "DEFINES",
  "CITES_PROVISION",
  "LATER_INSTANCE_OF",
  "HAS_AG_OPINION",
  // interpretation layer, used once the graph contains it
  "ABOUT",
  "UNDER_TOPIC",
  "CONCERNS",
  "HOLDS",
  "ANSWERS",
  "ADDRESSES",
  "OPINES",
  "AGREES_WITH",
  "REFINES",
  "DISTINGUISHES",
  "CONFLICTS_WITH",
  "POSSIBLY_CONFLICTS",
  "OVERRULES",
  "FOLLOWED_OPINION",
  "DEPARTED_FROM_OPINION",
];

/** Labels that are only structure or bookkeeping and add nothing as context on their own.
 * Passages of rulings are found by the vector search only: as neighbours of an article or a ruling
 * they would be arbitrary pieces of text. */
const SKIP_NEIGHBOURS = ["Law", "Party", "Court", "ExternalLaw", "RulingPassage"];

/** Candidates asked from the index (Vectorize allows at most 20 with metadata), and how many
 * passages of one ruling may be among the hits, so one long ruling cannot fill the context. */
export const CANDIDATES = 20;
export const PASSAGES_PER_RULING = 2;

export async function retrieve(env: Env, question: string): Promise<Hit[]> {
  const vector = await embed(env, question);
  const matches = await search(env, vector);
  if (matches.length === 0) return [];
  const graph = await expand(env, matches.map((m) => m.id));
  return matches
    .filter((m) => graph.has(m.id))
    .map((m) => ({ ...graph.get(m.id)!, score: m.score }));
}

export async function embed(env: Env, text: string): Promise<number[]> {
  let result: unknown;
  try {
    result = await env.AI.run(env.EMBEDDING_MODEL as Parameters<Ai["run"]>[0], { text: [text] } as never);
  } catch (error) {
    throw aiFailure("embedding model", error);
  }
  const vector = (result as { data?: number[][] }).data?.[0];
  if (!Array.isArray(vector) || vector.length === 0) throw new Error("embedding model returned no vector");
  return vector;
}

export async function search(env: Env, vector: number[]): Promise<{ id: string; score: number }[]> {
  let result: VectorizeMatches;
  try {
    result = await env.VECTORS.query(vector, { topK: Math.max(CANDIDATES, num(env.TOP_K, 8)), returnMetadata: "all" });
  } catch (error) {
    throw unavailable("vector index", error);
  }
  const minScore = num(env.MIN_SCORE, 0.45);
  const topK = num(env.TOP_K, 8);
  const seen = new Set<string>();
  const perRuling = new Map<string, number>();
  const hits: { id: string; score: number }[] = [];
  for (const match of [...result.matches].sort((a, b) => b.score - a.score)) {
    if (hits.length >= topK) break;
    // The node id lives in metadata: vector ids are capped at 64 bytes, so long ids are hashed.
    const id = String(match.metadata?.node_id ?? match.id);
    if (match.score < minScore || seen.has(id)) continue;
    const ruling = id.includes(":p:") ? id.slice(0, id.indexOf(":p:")) : null;
    if (ruling) {
      const count = perRuling.get(ruling) ?? 0;
      if (count >= PASSAGES_PER_RULING) continue;
      perRuling.set(ruling, count + 1);
    }
    seen.add(id);
    hits.push({ id, score: match.score });
  }
  return hits;
}

/** Read-only, fixed statement: user input only ever travels as a parameter. */
export const EXPAND_STATEMENT = `
UNWIND $ids AS hitId
MATCH (s:Node {id: hitId})
OPTIONAL MATCH (s)-[r]-(n:Node)
  WHERE type(r) IN $follow
    AND coalesce(r.review, '') <> 'rejected'
    AND NOT coalesce(n.stub, false)
    AND NONE(l IN labels(n) WHERE l IN $skip)
WITH s, r, n
ORDER BY coalesce(n.decision_date, '') DESC, n.id
WITH s, collect(CASE WHEN r IS NULL THEN NULL ELSE {
  type: type(r),
  outgoing: startNode(r) = s,
  layer: r.layer,
  review: r.review,
  extraction_confidence: r.extraction_confidence,
  evidence_kind: r.evidence_kind,
  node: n {.*, label: [l IN labels(n) WHERE l <> 'Node'][0]}
} END)[0..$perHit] AS links
RETURN s {.*, label: [l IN labels(s) WHERE l <> 'Node'][0]} AS node, links`;

export async function expand(env: Env, ids: string[]): Promise<Map<string, Omit<Hit, "score">>> {
  const rows = await cypher(env, EXPAND_STATEMENT, {
    ids,
    follow: FOLLOW,
    skip: SKIP_NEIGHBOURS,
    perHit: num(env.NEIGHBOURS_PER_HIT, 4),
  });
  const out = new Map<string, Omit<Hit, "score">>();
  for (const [node, links] of rows as [GraphNode, GraphLink[]][]) {
    if (node?.id) out.set(node.id, { node, links: links ?? [] });
  }
  return out;
}

/** Runs one statement through Neo4j's HTTPS Query API and returns the rows. */
export async function cypher(env: Env, statement: string, parameters: Record<string, unknown>): Promise<unknown[][]> {
  const url = `${env.NEO4J_QUERY_URL.replace(/\/+$/, "")}/db/${encodeURIComponent(env.NEO4J_DATABASE || "neo4j")}/query/v2`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${env.NEO4J_USERNAME}:${env.NEO4J_PASSWORD}`)}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ statement, parameters }),
    });
  } catch (error) {
    throw unavailable("graph database", error);
  }
  const body = (await response.json().catch(() => ({}))) as {
    data?: { values?: unknown[][] };
    errors?: { code: string; message: string }[];
  };
  // The Query API answers 202 even when the statement fails: the errors array is what counts.
  if (!response.ok || body.errors?.length) {
    const detail = body.errors?.map((e) => `${e.code}: ${e.message}`).join("; ") ?? `HTTP ${response.status}`;
    console.error(`graph database: ${detail}`);
    throw new ChatError("unavailable", 503, `graph database: ${detail}`, 300);
  }
  return body.data?.values ?? [];
}

function unavailable(what: string, error: unknown): ChatError {
  console.error(`${what} failed`, error);
  return new ChatError("unavailable", 503, `${what} unavailable`, 300);
}

function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
