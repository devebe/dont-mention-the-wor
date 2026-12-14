import type { ChatResult, Limits, Turn } from "./types";
import { UI_TEST_DELAY_MS, UI_TEST_WORD, uiTestAnswer } from "./uiTestAnswer";

/**
 * The chat, on the site's own address (ADR 0012): Cloudflare sends /api/* to the chat Worker, and
 * `npm run dev` forwards it (vite.config.ts). VITE_CHAT_ENDPOINT overrides it with a full address.
 */
export const CHAT_ENDPOINT: string = import.meta.env.VITE_CHAT_ENDPOINT ?? "/api/chat";
export const LIMITS_ENDPOINT = CHAT_ENDPOINT.replace(/\/api\/chat$/, "/api/limits");

export const MIN_QUESTION = 3;
export const MAX_QUESTION = 1000;
const HISTORY_TURNS = 3;
const MAX_HISTORY_ANSWER = 6000;

/**
 * The context for a follow-up (chat-api `history`): the last 3 answered turns, oldest first.
 * A "not found" answer is sent empty; errors and pending turns are skipped.
 */
export function buildHistory(turns: Turn[]): { question: string; answer: string }[] {
  return turns
    .filter((t) => t.response?.answer !== undefined)
    .slice(-HISTORY_TURNS)
    .map((t) => ({
      question: t.question,
      answer: t.response!.grounded ? t.response!.answer!.slice(0, MAX_HISTORY_ANSWER) : "",
    }));
}

/** Ask one question. Never throws: a failure comes back as an `error` the page can show. */
export async function askChat(question: string, previous: Turn[], fetchImpl: typeof fetch = fetch): Promise<ChatResult> {
  // Dev only (dropped from the live build): a fixed answer for checking the page, no chat call.
  if (import.meta.env.DEV && question.trim().toLowerCase() === UI_TEST_WORD) {
    await new Promise((done) => setTimeout(done, UI_TEST_DELAY_MS));
    return uiTestAnswer(question.trim());
  }
  const history = buildHistory(previous);
  const started = performance.now();
  try {
    const res = await fetchImpl(CHAT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(history.length ? { question, history } : { question }),
    });
    const body = await res.json().catch(() => ({ error: { code: "internal", message: "Onverwacht antwoord van de chat." } }));
    return {
      ...body,
      status: res.status,
      retryAfter: res.headers.get("Retry-After"),
      seconds: ((performance.now() - started) / 1000).toFixed(1),
    };
  } catch (err) {
    return { error: { code: "network", message: `De chat is niet bereikbaar: ${(err as Error).message}` }, status: 0 };
  }
}

/** Today's counts, without asking a question. Null when the chat does not report them. */
export async function fetchLimits(fetchImpl: typeof fetch = fetch): Promise<Limits | null> {
  try {
    const res = await fetchImpl(LIMITS_ENDPOINT);
    if (!res.ok) return null;
    const data = await res.json();
    return data?.limits ?? null;
  } catch {
    return null;
  }
}
