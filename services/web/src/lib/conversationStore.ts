import type { Conversation } from "./types";

// Conversations stay in this browser only (localStorage). The stored data carries a version number,
// so the format can change later without losing what people saved.
export const STORE_KEY = "wor-chat:conversations";
const PROTOTYPE_KEY = "wor-chat-test:conversations"; // the prototype's plain array, same origin
export const STORE_VERSION = 1;

interface Stored { version: number; conversations: Conversation[] }

/**
 * The browser's storage, or null where it is refused: a "block site data" policy (common on work
 * computers) makes even reading `localStorage` throw. Then nothing is kept, and the site still works.
 */
function browserStorage(): Storage | null {
  try { return localStorage; } catch { return null; }
}

export function loadConversations(storage: Storage | null = browserStorage()): Conversation[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORE_KEY);
    if (raw) {
      const data = JSON.parse(raw) as Stored;
      if (data.version === STORE_VERSION && Array.isArray(data.conversations)) return data.conversations;
      return [];
    }
    const old = storage.getItem(PROTOTYPE_KEY); // carry over what was asked on the prototype
    const list = old ? JSON.parse(old) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * Save, dropping the oldest conversations while the browser's storage is full.
 * Returns how many were dropped, so the page can say so.
 */
export function saveConversations(conversations: Conversation[], storage: Storage | null = browserStorage()): number {
  if (!storage) return 0; // storage refused: nothing is kept, which is not a full storage
  let list = conversations;
  for (;;) {
    try {
      storage.setItem(STORE_KEY, JSON.stringify({ version: STORE_VERSION, conversations: list } satisfies Stored));
      return conversations.length - list.length;
    } catch {
      if (list.length <= 1) return conversations.length - list.length; // nothing more to drop
      list = list.slice(0, -1); // the list is kept newest first
    }
  }
}

/** Title for a conversation: its first question, shortened. */
export function titleFor(question: string): string {
  return question.length > 60 ? question.slice(0, 57) + "…" : question;
}

/** Newest activity first. */
export function newestFirst(conversations: Conversation[]): Conversation[] {
  const at = (c: Conversation) => c.updated ?? c.turns.at(-1)?.at ?? "";
  return [...conversations].sort((a, b) => at(b).localeCompare(at(a)));
}

/**
 * The conversation's title once the answer to its first question is in: the chat's short summary
 * (chat-api `title`, decision 0011), unless the visitor renamed the conversation while waiting.
 * Otherwise the title stays as it is (the question, shortened).
 */
export function titleAfterAnswer(now: string, provisional: string, firstQuestion: boolean, summary?: string): string {
  return firstQuestion && summary && now === provisional ? summary : now;
}
