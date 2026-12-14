import type { UsageCounter } from "./limits";

export interface Env {
  AI: Ai;
  VECTORS: VectorizeIndex;
  BURST_LIMIT: RateLimit;
  USAGE: DurableObjectNamespace<UsageCounter>;

  CHAT_MODEL: string;
  EMBEDDING_MODEL: string;
  TEMPERATURE: string;
  MAX_ANSWER_TOKENS: string;
  TOP_K: string;
  MIN_SCORE: string;
  NEIGHBOURS_PER_HIT: string;
  DAILY_LIMIT_PER_VISITOR: string;
  DAILY_LIMIT_TOTAL: string;
  PER_MINUTE_LIMIT: string; // informational: must equal ratelimits[0].simple.limit in wrangler.jsonc
  ALLOWED_ORIGINS: string;

  // secrets
  NEO4J_QUERY_URL: string;
  NEO4J_USERNAME: string;
  NEO4J_PASSWORD: string;
  NEO4J_DATABASE: string;
  VISITOR_SALT: string;
  /** Optional: turns on POST /api/admin/reset-limits (chat-api "Admin: reset limits"). Unset, the route does not exist. */
  ADMIN_TOKEN?: string;
}

export type Lang = "nl" | "en";

/** One earlier turn of a conversation, as the client sends it (chat-api `history`). */
export interface Turn {
  question: string;
  answer: string;
}

/** A node as it comes back from Neo4j: its properties plus its vocabulary label. */
export interface GraphNode {
  id: string;
  label: string;
  [property: string]: unknown;
}

/** A relationship from a retrieved node to a neighbour. */
export interface GraphLink {
  type: string;
  outgoing: boolean; // true: (hit)-[type]->(neighbour)
  layer?: string;
  review?: string;
  extraction_confidence?: string;
  evidence_kind?: string;
  node: GraphNode;
}

/** A vector search hit, expanded with its graph neighbourhood. */
export interface Hit {
  node: GraphNode;
  score: number;
  links: GraphLink[];
}

/** One numbered entry in the context the model sees; becomes a source when cited. */
export interface ContextEntry {
  ref: string; // S1, S2, ...
  node: GraphNode;
  citation: string;
  url: string | null;
  text: string; // what the model reads
  excerpt: string; // what the user sees (≤ 300 chars)
}

export interface Source {
  ref: string;
  node_id: string;
  kind: string;
  citation: string;
  url: string | null;
  excerpt: string;
}

export interface ChatAnswer {
  answer: string;
  grounded: boolean;
  sources: Source[];
  disclaimer: string;
  lang: Lang;
  model: string;
  /** EU AI Act art. 50 lid 2 (chat-api 0.6): true when the language model wrote `answer`. */
  ai_generated: boolean;
  truncated: boolean;
}

/** Today's usage as reported to the user (chat-api `limits`). */
export interface Limits {
  visitor: { used: number; limit: number };
  site: { used: number; limit: number };
  per_minute: number;
  resets_at: string;
}

/** What the endpoint returns on 200: the answer, the question as understood, today's usage, and for a
 * new conversation its title. */
export interface ChatResponse extends ChatAnswer {
  search_question: string;
  limits: Limits;
  title?: string; // only for the first question of a conversation (decision 0011)
}

export type ErrorCode =
  | "invalid_request"
  | "not_found"
  | "method_not_allowed"
  | "rate_limited"
  | "daily_limit"
  | "capacity_reached"
  | "unavailable"
  | "internal";

export class ChatError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    message: string,
    readonly retryAfter?: number,
    readonly limits?: Limits,
  ) {
    super(message);
  }
}

/** Maps a Workers AI failure to the right error. A used-up daily allocation (code 4006, a message
 * about neurons) means "come back tomorrow", not "down". */
export function aiFailure(what: string, error: unknown): ChatError {
  const message = String((error as Error)?.message ?? error);
  console.error(`${what} failed`, message);
  if (/4006|neuron|allocation/i.test(message)) {
    return new ChatError("capacity_reached", 503, "Workers AI daily allocation used up", 3600);
  }
  return new ChatError("unavailable", 503, `${what} unavailable`, 300);
}
