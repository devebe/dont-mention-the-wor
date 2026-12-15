import { describe, expect, it, vi } from "vitest";
import { splitBlocks, splitRefs } from "../src/lib/answerText";
import { askChat, buildHistory, fetchLimits } from "../src/lib/chatClient";
import { loadConversations, newestFirst, saveConversations, STORE_KEY, titleAfterAnswer, titleFor } from "../src/lib/conversationStore";
import type { Conversation, Turn } from "../src/lib/types";
import { UI_TEST_DELAY_MS } from "../src/lib/uiTestAnswer";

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

  it("turns consecutive \"- \" lines into one list, without the dashes, and keeps the rest as text", () => {
    expect(splitBlocks("Twee punten:\n- een [S1];\n* twee.\n\nVerder.")).toEqual([
      { kind: "text", text: "Twee punten:", spaced: false },
      { kind: "list", items: ["een [S1];", "twee."], spaced: false },
      { kind: "text", text: "Verder.", spaced: true },
    ]);
    expect(splitBlocks("Geen lijst - ook niet hier.")).toEqual([{ kind: "text", text: "Geen lijst - ook niet hier.", spaced: false }]);
  });

  it("splits paragraphs on blank lines and keeps single line breaks inside one", () => {
    expect(splitBlocks("Een\nregel verder.\n\n\nTwee.\n")).toEqual([
      { kind: "text", text: "Een\nregel verder.", spaced: false },
      { kind: "text", text: "Twee.", spaced: true },
    ]);
  });
});

describe("UI test answer (dev only)", () => {
  it("answers 'uitest' with a fixed answer, without calling the chat", async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn();
    const pending = askChat("  UITest ", [], fetchImpl as unknown as typeof fetch);
    await vi.advanceTimersByTimeAsync(UI_TEST_DELAY_MS);
    const result = await pending;
    vi.useRealTimers();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.grounded).toBe(true);
    expect(result.answer).toContain("testantwoord");
    // every marker in the answer has a source
    const refs = new Set(result.sources!.map((s) => s.ref));
    for (const [, ref] of result.answer!.matchAll(/\[(S\d+)\]/g)) expect(refs.has(ref)).toBe(true);
  });

  it("sends any other question to the chat", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ answer: "x" }));
    await askChat("uitest graag", [], fetchImpl as unknown as typeof fetch);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});

describe("visible height (keyboard on phones)", () => {
  it("sizes the page to the part above the keyboard and undoes the browser's shift", async () => {
    const { renderHook } = await import("@testing-library/react");
    const { APP_HEIGHT, useVisibleHeight } = await import("../src/lib/useVisibleHeight");
    const listeners: Record<string, () => void> = {};
    const viewport = { height: 800, addEventListener: (t: string, f: () => void) => { listeners[t] = f; }, removeEventListener: vi.fn() };
    const scrollTo = vi.fn();
    const win = { visualViewport: viewport, document, scrollY: 0, scrollTo } as unknown as Window;
    const { unmount } = renderHook(() => useVisibleHeight(win));
    expect(document.documentElement.style.getPropertyValue(APP_HEIGHT)).toBe("800px");

    viewport.height = 460.4; // the keyboard opens
    (win as { scrollY: number }).scrollY = 300; // and the browser shifts the page up
    listeners.resize();
    expect(document.documentElement.style.getPropertyValue(APP_HEIGHT)).toBe("460px");
    expect(scrollTo).toHaveBeenCalledWith(0, 0);

    unmount();
    expect(document.documentElement.style.getPropertyValue(APP_HEIGHT)).toBe("");
  });
});

describe("conversations where the browser refuses storage", () => {
  it("loads none and saves nothing, without throwing (a work computer that blocks site data)", () => {
    const original = Object.getOwnPropertyDescriptor(window, "localStorage")!;
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() { throw new DOMException("Access is denied for this document.", "SecurityError"); },
    });
    try {
      expect(loadConversations()).toEqual([]);
      expect(saveConversations([{ id: "c1", title: "t", turns: [] }])).toBe(0);
    } finally {
      Object.defineProperty(window, "localStorage", original);
    }
  });
});
