import { buildContext } from "./context";
import { TEXTS } from "./lang";
import { NO_ANSWER, SYSTEM_PROMPT, userMessage } from "./prompt";
import { aiFailure, type ChatAnswer, type ContextEntry, type Env, type Hit, type Lang, type Source } from "./types";

export async function answerQuestion(env: Env, question: string, lang: Lang, hits: Hit[]): Promise<ChatAnswer> {
  const { entries, prompt } = buildContext(hits);
  if (entries.length === 0) return notGrounded(env, lang);
  const { text, truncated } = await generate(env, userMessage(prompt, question));
  if (!truncated) return checkAnswer(text, entries, env, lang);
  // Hit the length limit: end at the last complete sentence and say it was shortened.
  const kept = lastCompleteSentence(text);
  const result = checkAnswer(kept, entries, env, lang);
  if (!result.grounded) return result;
  return { ...result, answer: `${result.answer}\n\n${TEXTS[lang].truncatedNote}`, truncated: true };
}

/** Everything up to the end of the last complete sentence (its citation markers included). */
export function lastCompleteSentence(text: string): string {
  let end = 0;
  for (const match of text.matchAll(/[.!?:](?:\s*\[S\d+\])*(?=\s|$)|\[S\d+\](?=\s*\n)/g)) {
    end = match.index + match[0].length;
  }
  return text.slice(0, end).trim();
}

async function generate(env: Env, content: string): Promise<{ text: string; truncated: boolean }> {
  let result: unknown;
  try {
    result = await env.AI.run(env.CHAT_MODEL as Parameters<Ai["run"]>[0], {
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content },
      ],
      temperature: Number(env.TEMPERATURE) || 0.1,
      max_tokens: maxTokens(env),
    } as never);
  } catch (error) {
    throw aiFailure("chat model", error);
  }
  const { response, usage } = result as { response?: unknown; usage?: { completion_tokens?: number } };
  const text = typeof response === "string" ? response : "";
  return { text, truncated: wasCutOff(text, usage?.completion_tokens, maxTokens(env)) };
}

function maxTokens(env: Env): number {
  return Number(env.MAX_ANSWER_TOKENS) || 1000;
}

/** The model stopped at the token limit. Workers AI reports the tokens used; if it doesn't, an
 * answer that does not end like a sentence, list item or citation is taken as cut off. */
export function wasCutOff(text: string, completionTokens: number | undefined, max: number): boolean {
  if (typeof completionTokens === "number") return completionTokens >= max;
  return text.trim() !== "" && !/[.!?:)\]»”"]\s*$/.test(text.trim());
}

/**
 * Enforces "no citation, no claim" on what the model wrote: references it invented are removed,
 * the remaining ones are renumbered in order of first use, and an answer without any valid
 * reference is replaced by the fixed "not found" text.
 */
export function checkAnswer(raw: string, entries: ContextEntry[], env: Pick<Env, "CHAT_MODEL">, lang: Lang): ChatAnswer {
  // NO_ANSWER as the whole reply (or its start) means "not in the sources". Inside an otherwise cited
  // answer it is the model marking an uncovered part: drop that line, keep the rest (seen live,
  // 2026-12-12: "NO_ANSWER about the procedure when ..." after a fully cited answer).
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith(NO_ANSWER)) return notGrounded(env, lang);
  const text = trimmed
    .split("\n")
    .filter((line) => !line.includes(NO_ANSWER))
    .join("\n")
    .trim();
  if (!text) return notGrounded(env, lang);

  const byRef = new Map(entries.map((e) => [e.ref, e]));
  const renumber = new Map<string, string>();
  const sources: Source[] = [];

  // "[S1, S3]" and "[S1; S3]" → "[S1][S3]"; then keep only known references.
  const normalised = text.replace(/\[\s*(S\d+(?:\s*[,;]\s*S\d+)+)\s*\]/g, (_, list: string) =>
    list.split(/[,;]/).map((r) => `[${r.trim()}]`).join(""),
  );
  const answer = normalised
    .replace(/\[(S\d+)\]/g, (_, ref: string) => {
      const entry = byRef.get(ref);
      if (!entry) return "";
      let mine = renumber.get(ref);
      if (!mine) {
        mine = `S${renumber.size + 1}`;
        renumber.set(ref, mine);
        sources.push({
          ref: mine,
          node_id: entry.node.id,
          kind: entry.node.label,
          citation: entry.citation,
          url: entry.url,
          excerpt: entry.excerpt,
        });
      }
      return `[${mine}]`;
    })
    .replace(/[ \t]+([.,;:])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  if (sources.length === 0) return notGrounded(env, lang);
  return { answer, grounded: true, sources, disclaimer: TEXTS[lang].disclaimer, lang, model: env.CHAT_MODEL, ai_generated: true, truncated: false };
}

export function notGrounded(env: Pick<Env, "CHAT_MODEL">, lang: Lang): ChatAnswer {
  const t = TEXTS[lang];
  return { answer: t.noAnswer, grounded: false, sources: [], disclaimer: t.disclaimer, lang, model: env.CHAT_MODEL, ai_generated: false, truncated: false };
}
