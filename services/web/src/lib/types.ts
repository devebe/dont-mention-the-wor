// Shapes from docs/contracts/chat-api.md (0.6). Only what the site reads.

export interface Source {
  ref: string; // "S1"
  node_id: string;
  kind: string; // Article, Paragraph, Ruling, …
  citation: string; // "art. 27 lid 1 WOR" or an ECLI
  url: string | null;
  excerpt: string;
}

/** Today's usage (chat-api `limits`). */
export interface Limits {
  visitor: { used: number; limit: number };
  site: { used: number; limit: number };
  per_minute: number;
  resets_at: string;
}

/** What came back for one question: an answer or an error, plus what the site measured itself. */
export interface ChatResult {
  answer?: string;
  grounded?: boolean;
  truncated?: boolean;
  sources?: Source[];
  model?: string;
  ai_generated?: boolean; // EU AI Act art. 50 lid 2 mark (chat-api 0.6); absent in conversations stored before 0.6
  search_question?: string;
  title?: string; // 3–6 word title, only for the first question of a conversation (chat-api 0.4)
  limits?: Limits;
  disclaimer?: string;
  error?: { code: string; message: string };
  status: number; // HTTP status; 0 when the chat could not be reached
  retryAfter?: string | null;
  seconds?: string;
}

/** Whether a language model wrote this answer. Answers stored before chat-api 0.6 lack the mark;
 * every grounded answer was model-written, so that is the fallback (ADR 0014). */
export function isAiGenerated(r: ChatResult): boolean {
  return r.ai_generated ?? r.grounded === true;
}

export interface Turn {
  id: string;
  question: string;
  at: string; // ISO time the question was asked
  response: ChatResult | null; // null while pending
}

export interface Conversation {
  id: string;
  title: string;
  turns: Turn[];
  updated?: string; // ISO time of the last question, for "newest first"
}
