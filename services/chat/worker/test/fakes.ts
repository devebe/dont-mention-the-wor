import { REWRITE_PROMPT } from "../src/followup";
import { TITLE_PROMPT } from "../src/title";
import type { Env, GraphNode } from "../src/types";

export const NODES: Record<string, GraphNode> = {
  "wor:art:27": { id: "wor:art:27", label: "Article", number: "27", text: "1. De ondernemer behoeft de instemming van de ondernemingsraad voor ..." },
  "wor:art:27:lid:1": { id: "wor:art:27:lid:1", label: "Paragraph", number: "1", text: "De ondernemer behoeft de instemming van de ondernemingsraad voor elk door hem voorgenomen besluit tot vaststelling, wijziging of intrekking van ..." },
  "wor:art:27:lid:1:onder:b": { id: "wor:art:27:lid:1:onder:b", label: "Item", letter: "b", text: "een regeling op het gebied van de werk- en rusttijden of vakantieregeling;" },
  "ecli:ECLI:NL:RBMNE:2024:1726": {
    id: "ecli:ECLI:NL:RBMNE:2024:1726", label: "Ruling", ecli: "ECLI:NL:RBMNE:2024:1726", court: "Rechtbank Midden-Nederland",
    decision_date: "2024-04-17", summary: "Maandrooster niet instemmingsplichtig.", url: "https://uitspraken.rechtspraak.nl/details?id=ECLI:NL:RBMNE:2024:1726",
  },
};

export interface FakeOptions {
  matches?: { id: string; score: number; metadata?: Record<string, string> }[];
  modelAnswer?: string;
  rewrite?: string; // what the model returns when asked to rewrite a follow-up
  title?: string; // what the model returns when asked for a conversation title
  titleError?: string; // only the title call fails
  aiError?: string;
  neo4jErrors?: { code: string; message: string }[];
  burstOk?: boolean;
  dailyOk?: boolean[]; // visitor, global
  used?: { visitor: number; site: number }; // counts before this request
  usage?: { completion_tokens?: number }; // what Workers AI reports for the answer
}

export interface Calls {
  chat: { messages: { role: string; content: string }[]; temperature: number }[];
  rewrite: { messages: { role: string; content: string }[]; temperature: number }[];
  title: { messages: { role: string; content: string }[]; temperature: number }[];
  embedded: string[];
  cypher: { statement: string; parameters: Record<string, unknown> }[];
}

export function fakeEnv(options: FakeOptions = {}): { env: Env; calls: Calls; restore: () => void } {
  const calls: Calls = { chat: [], rewrite: [], title: [], embedded: [], cypher: [] };
  const daily = [...(options.dailyOk ?? [true, true])];
  const counts: Record<string, number> = { visitor: options.used?.visitor ?? 2, global: options.used?.site ?? 10 };
  const which = (name: string) => (name === "global" ? "global" : "visitor");

  const AI = {
    run: async (model: string, input: Record<string, unknown>) => {
      if (options.aiError) throw new Error(options.aiError);
      if (model.includes("bge-m3")) {
        calls.embedded.push(...(input.text as string[]));
        return { data: [new Array(1024).fill(0.01)], shape: [1, 1024] };
      }
      const messages = input.messages as { content: string }[];
      if (messages[0].content === TITLE_PROMPT) {
        calls.title.push(input as never);
        if (options.titleError) throw new Error(options.titleError);
        return { response: options.title ?? "Instemmingsrecht bij roosters" };
      }
      if (messages[0].content === REWRITE_PROMPT) {
        calls.rewrite.push(input as never);
        return { response: options.rewrite ?? "Heeft de OR instemmingsrecht bij roosters als de OR weigert?" };
      }
      calls.chat.push(input as never);
      return { response: options.modelAnswer ?? "Instemming is nodig voor werktijdenregelingen [S1].", usage: options.usage };
    },
  };
  const VECTORS = {
    query: async () => ({
      count: 0,
      matches: (options.matches ?? [
        { id: "wor:art:27:lid:1:onder:b", score: 0.71, metadata: { node_id: "wor:art:27:lid:1:onder:b" } },
      ]).map((m) => ({ ...m, metadata: m.metadata ?? { node_id: m.id } })),
    }),
  };

  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    calls.cypher.push(body);
    if (options.neo4jErrors) return Response.json({ errors: options.neo4jErrors }, { status: 202 });
    const values = (body.parameters.ids as string[])
      .filter((id) => NODES[id])
      .map((id) => [
        NODES[id],
        id === "wor:art:27:lid:1:onder:b"
          ? [
              { type: "CONTAINS", outgoing: false, layer: "source", review: "not-required", node: NODES["wor:art:27:lid:1"] },
              { type: "CITES_PROVISION", outgoing: false, layer: "pattern", review: "not-required", node: NODES["ecli:ECLI:NL:RBMNE:2024:1726"] },
            ]
          : [],
      ]);
    return Response.json({ data: { fields: ["node", "links"], values } }, { status: 202 });
  }) as typeof fetch;

  const env = {
    AI,
    VECTORS,
    BURST_LIMIT: { limit: async () => ({ success: options.burstOk ?? true }) },
    USAGE: {
      idFromName: (name: string) => name,
      get: (name: string) => ({
        take: async () => {
          const allowed = daily.shift() ?? true;
          if (allowed) counts[which(name)]++;
          return { allowed, used: counts[which(name)] };
        },
        peek: async () => counts[which(name)],
        reset: async () => void (counts[which(name)] = 0),
      }),
    },
    CHAT_MODEL: "@cf/mistralai/mistral-small-3.1-24b-instruct",
    EMBEDDING_MODEL: "@cf/baai/bge-m3",
    TEMPERATURE: "0.1",
    MAX_ANSWER_TOKENS: "1000",
    TOP_K: "8",
    MIN_SCORE: "0.45",
    NEIGHBOURS_PER_HIT: "4",
    DAILY_LIMIT_PER_VISITOR: "20",
    DAILY_LIMIT_TOTAL: "60",
    PER_MINUTE_LIMIT: "4",
    NEO4J_DATABASE: "neo4j",
    ALLOWED_ORIGINS: "https://example.org",
    NEO4J_QUERY_URL: "https://abcd.databases.neo4j.io/",
    NEO4J_USERNAME: "neo4j",
    NEO4J_PASSWORD: "secret",
    VISITOR_SALT: "salt",
  } as unknown as Env;

  return { env, calls, restore: () => (globalThis.fetch = realFetch) };
}

export function ask(body: unknown, init: RequestInit = {}): Request {
  return new Request("https://chat.example/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.9", Origin: "https://example.org" },
    body: typeof body === "string" ? body : JSON.stringify(body),
    ...init,
  });
}
