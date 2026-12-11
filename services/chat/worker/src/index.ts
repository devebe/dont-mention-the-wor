import { answerQuestion, notGrounded } from "./answer";
import { detectLang, TEXTS } from "./lang";
import { enforceLimits } from "./limits";
import { retrieve } from "./retrieve";
import { ChatError, type Env, type Lang } from "./types";

export { UsageCounter } from "./limits";

/** Cloudflare Worker serving docs/contracts/chat-api.md. Explained in docs/explainers/chat-worker.md. */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(request, env);
    const url = new URL(request.url);
    let lang: Lang = "nl";

    try {
      if (url.pathname !== "/api/chat") throw new ChatError("not_found", 404, "not found");
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
      if (request.method !== "POST") throw new ChatError("method_not_allowed", 405, "use POST");

      const body = await parseRequest(request);
      lang = body.lang ?? detectLang(body.question);

      await enforceLimits(env, request);
      const hits = await retrieve(env, body.question);
      const result = hits.length ? await answerQuestion(env, body.question, lang, hits) : notGrounded(env, lang);
      return json(result, 200, cors);
    } catch (error) {
      const known = error instanceof ChatError ? error : new ChatError("internal", 500, String(error));
      if (!(error instanceof ChatError)) console.error("unexpected error", error);
      const headers = { ...cors, ...(known.retryAfter ? { "Retry-After": String(known.retryAfter) } : {}) };
      const t = TEXTS[lang];
      return json({ error: { code: known.code, message: t.errors[known.code] }, disclaimer: t.disclaimer }, known.status, headers);
    }
  },
} satisfies ExportedHandler<Env>;

export async function parseRequest(request: Request): Promise<{ question: string; lang?: Lang }> {
  const invalid = () => new ChatError("invalid_request", 400, "invalid request");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw invalid();
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw invalid();
  const { question, lang, ...rest } = body as Record<string, unknown>;
  if (Object.keys(rest).length > 0) throw invalid();
  if (typeof question !== "string") throw invalid();
  const trimmed = question.trim();
  if (trimmed.length < 3 || trimmed.length > 1000) throw invalid();
  if (lang !== undefined && lang !== "nl" && lang !== "en") throw invalid();
  return { question: trimmed, lang };
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get("Origin");
  const allowed = (env.ALLOWED_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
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
