import { describe, expect, it, vi } from "vitest";
import { splitRefs } from "../src/lib/answerText";
import { askChat, buildHistory, fetchLimits } from "../src/lib/chatClient";
import { loadConversations, newestFirst, saveConversations, STORE_KEY, titleAfterAnswer, titleFor } from "../src/lib/conversationStore";
import type { Conversation, Turn } from "../src/lib/types";

const turn = (question: string, response: Turn["response"], at = "2026-12-12T10:00:00Z"): Turn => ({ id: question, question, at, response });

describe("follow-up history", () => {
  it("sends the last 3 answered turns, oldest first; 'not found' empty, errors and pending skipped", () => {
    const turns = [
      turn("q1", { answer: "a1", grounded: true, status: 200 }),
      turn("q2", { answer: "a2", grounded: true, status: 200 }),
      turn("q3", { error: { code: "internal", message: "x" }, status: 500 }),
      turn("q4", { answer: "niet gevonden", grounded: false, status: 200 }),
      turn("q5", { answer: "a5", grounded: true, status: 200 }),
      turn("q6", null),
    ];
    expect(buildHistory(turns)).toEqual([
      { question: "q2", answer: "a2" },
      { question: "q4", answer: "" },
      { question: "q5", answer: "a5" },
    ]);
  });

  it("caps a long answer at 6000 characters", () => {
    expect(buildHistory([turn("q", { answer: "x".repeat(7000), grounded: true, status: 200 })])[0].answer).toHaveLength(6000);
  });
});

describe("chat client", () => {
  it("sends history only when there is some, and reads Retry-After", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ error: { code: "rate_limited", message: "wacht" } }), { status: 429, headers: { "Retry-After": "42" } }));
    const result = await askChat("Wat is art. 27?", [], fetchImpl as unknown as typeof fetch);
    expect(JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ question: "Wat is art. 27?" });
    expect(result).toMatchObject({ status: 429, retryAfter: "42", error: { code: "rate_limited" } });
  });

  it("turns an unreachable chat into a 'network' error instead of throwing", async () => {
    const result = await askChat("vraag", [], (async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch);
    expect(result).toMatchObject({ status: 0, error: { code: "network" } });
  });

  it("reads today's limits, or nothing when the chat has none", async () => {
    const limits = { visitor: { used: 1, limit: 20 }, site: { used: 1, limit: 60 }, per_minute: 4, resets_at: "2026-12-13T00:00:00Z" };
    expect(await fetchLimits((async () => new Response(JSON.stringify({ limits }))) as unknown as typeof fetch)).toEqual(limits);
    expect(await fetchLimits((async () => new Response("", { status: 404 })) as unknown as typeof fetch)).toBeNull();
  });
});

describe("conversation store", () => {
  const conv = (id: string, at: string): Conversation => ({ id, title: id, turns: [turn(id, null, at)], updated: at });

  it("saves with a version and loads it back", () => {
    saveConversations([conv("a", "2026-12-12T10:00:00Z")]);
    expect(JSON.parse(localStorage.getItem(STORE_KEY)!).version).toBe(1);
    expect(loadConversations().map((c) => c.id)).toEqual(["a"]);
  });

  it("carries over the prototype's conversations", () => {
    localStorage.setItem("wor-chat-test:conversations", JSON.stringify([conv("old", "2026-12-11T10:00:00Z")]));
    expect(loadConversations().map((c) => c.id)).toEqual(["old"]);
  });

  it("survives broken stored data", () => {
    localStorage.setItem(STORE_KEY, "{not json");
    expect(loadConversations()).toEqual([]);
  });

  it("drops the oldest conversations when storage is full, and says how many", () => {
    let calls = 0;
    const full = { setItem: () => { if (++calls < 3) throw new DOMException("full", "QuotaExceededError"); }, getItem: () => null } as unknown as Storage;
    expect(saveConversations([conv("a", "3"), conv("b", "2"), conv("c", "1")], full)).toBe(2);
  });

  it("sorts newest first and shortens titles", () => {
    expect(newestFirst([conv("a", "2026-12-11T00:00:00Z"), conv("b", "2026-12-12T00:00:00Z")]).map((c) => c.id)).toEqual(["b", "a"]);
    expect(titleFor("x".repeat(80))).toHaveLength(58);
  });
});

describe("conversation title after the first answer", () => {
  const question = "Mag de OR meebeslissen over nieuwe werkroosters?";
  it("takes the chat's summary for a new conversation", () => {
    expect(titleAfterAnswer(question, question, true, "Instemmingsrecht bij werkroosters")).toBe("Instemmingsrecht bij werkroosters");
  });
  it("keeps the question without a summary, and keeps a name the visitor gave meanwhile", () => {
    expect(titleAfterAnswer(question, question, true, undefined)).toBe(question);
    expect(titleAfterAnswer("Roosters", question, true, "Instemmingsrecht bij werkroosters")).toBe("Roosters");
  });
  it("never changes the title on a follow-up", () => {
    expect(titleAfterAnswer("Roosters", "Roosters", false, "Iets anders")).toBe("Roosters");
  });
});

describe("answer text", () => {
  it("splits [S1] markers from text and keeps HTML as text", () => {
    expect(splitRefs("Ja [S1], <b>echt</b> [S12].")).toEqual([
      { text: "Ja " }, { ref: "S1" }, { text: ", <b>echt</b> " }, { ref: "S12" }, { text: "." },
    ]);
  });
});
