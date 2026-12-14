import { answerQuestion, notGrounded } from "./answer";
import { standaloneQuestion } from "./followup";
import { detectLang, TEXTS } from "./lang";
import { currentLimits, enforceLimits } from "./limits";
import { ADMIN_RESET_PATH, resetLimits } from "./admin";
import { retrieve } from "./retrieve";
import { conversationTitle } from "./title";
import { ChatError, type ChatResponse, type Env, type Lang, type Turn } from "./types";

export { UsageCounter } from "./limits";

/** Cloudflare Worker serving docs/contracts/chat-api.md. Explained in docs/explainers/chat-worker.md. */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(request, env);
    const url = new URL(request.url);
    let lang: Lang = "nl";

    try {
      if (url.pathname === "/api/limits") {
        // Today's counts without counting anything, so the page can show them before a question.
        const asked = url.searchParams.get("lang");
        if (asked === "en" || asked === "nl") lang = asked;
        if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
        if (request.method !== "GET") throw new ChatError("method_not_allowed", 405, "use GET");
        return json({ limits: await currentLimits(env, request), disclaimer: TEXTS[lang].disclaimer }, 200, cors);
      }
      if (url.pathname === ADMIN_RESET_PATH) return json(await resetLimits(request, env), 200, {}); // no CORS: terminal only
      if (url.pathname !== "/api/chat") throw new ChatError("not_found", 404, "not found");
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
      if (request.method !== "POST") throw new ChatError("method_not_allowed", 405, "use POST");

      const body = await parseRequest(request);
      lang = body.lang ?? detectLang(body.question, body.history.at(-1)?.question);

      const limits = await enforceLimits(env, request);
      // A new conversation also gets a short title, written alongside the search and the answer.
      const title = body.history.length === 0 ? conversationTitle(env, body.question) : Promise.resolve(undefined);
      // A follow-up is first rewritten to stand on its own; from here on only that question counts.
      const searchQuestion = await standaloneQuestion(env, body.question, body.history);
      const hits = await retrieve(env, searchQuestion);
      const result = hits.length ? await answerQuestion(env, searchQuestion, lang, hits) : notGrounded(env, lang);
      const titled = await title;
      const response: ChatResponse = { ...result, search_question: searchQuestion, limits, ...(titled ? { title: titled } : {}) };
      return json(response, 200, cors);
    } catch (error) {
      const known = error instanceof ChatError ? error : new ChatError("internal", 500, String(error));
      if (!(error instanceof ChatError)) console.error("unexpected error", error);
      const headers = { ...cors, ...(known.retryAfter ? { "Retry-After": String(known.retryAfter) } : {}) };
      const t = TEXTS[lang];
      const body = { error: { code: known.code, message: t.errors[known.code] }, disclaimer: t.disclaimer };
      return json(known.limits ? { ...body, limits: known.limits } : body, known.status, headers);
    }
  },
} satisfies ExportedHandler<Env>;

const MAX_HISTORY = 3;

export async function parseRequest(request: Request): Promise<{ question: string; lang?: Lang; history: Turn[] }> {
  const invalid = () => new ChatError("invalid_request", 400, "invalid request");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw invalid();
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw invalid();
  const { question, lang, history, ...rest } = body as Record<string, unknown>;
  if (Object.keys(rest).length > 0) throw invalid();
  if (typeof question !== "string") throw invalid();
  const trimmed = question.trim();
  if (trimmed.length < 3 || trimmed.length > 1000) throw invalid();
  if (lang !== undefined && lang !== "nl" && lang !== "en") throw invalid();
  return { question: trimmed, lang, history: parseHistory(history, invalid) };
}

function parseHistory(history: unknown, invalid: () => Error): Turn[] {
  if (history === undefined) return [];
  if (!Array.isArray(history) || history.length > MAX_HISTORY) throw invalid();
  return history.map((turn) => {
    if (typeof turn !== "object" || turn === null || Array.isArray(turn)) throw invalid();
    const { question, answer, ...rest } = turn as Record<string, unknown>;
    if (Object.keys(rest).length > 0 || typeof question !== "string" || typeof answer !== "string") throw invalid();
    const q = question.trim();
    if (q.length < 3 || q.length > 1000 || answer.length > 6000) throw invalid();
    return { question: q, answer };
  });
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get("Origin");
  const allowed = (env.ALLOWED_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Expose-Headers": "Retry-After",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(data: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
