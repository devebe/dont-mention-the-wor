import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { AppShell } from "../src/components/AppShell";
import { loadConversations } from "../src/lib/conversationStore";
import { renderWithTheme } from "./render";

const limits = { visitor: { used: 2, limit: 20 }, site: { used: 5, limit: 60 }, per_minute: 4, resets_at: "2026-12-13T00:00:00Z" };

describe("the whole page", () => {
  it("asks an example question, shows the answer, updates the meter and saves the conversation", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/api/limits")
      ? new Response(JSON.stringify({ limits, disclaimer: "d" }))
      : new Response(JSON.stringify({
          answer: "Ja, voor roosters [S1].", title: "Instemmingsrecht bij roosters", grounded: true, truncated: false, model: "m", search_question: "x", disclaimer: "Niet beoordeeld.",
          sources: [{ ref: "S1", node_id: "n", kind: "Article", citation: "art. 27 WOR", url: null, excerpt: "…" }],
          limits: { ...limits, visitor: { used: 3, limit: 20 } },
        }))));
    localStorage.setItem("wor-chat:side-panel", "open");
    renderWithTheme(<AppShell themePreference="light" onThemeChange={() => {}} />);
    expect(await screen.findByText("Nog 18 van 20 vragen vandaag.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Wanneer heeft de ondernemingsraad instemmingsrecht?" }));
    expect(await screen.findByText("Niet beoordeeld.")).toBeTruthy();
    expect(screen.getByText("Nog 17 van 20 vragen vandaag.")).toBeTruthy();
    expect(loadConversations()[0].title).toBe("Instemmingsrecht bij roosters"); // the chat's summary, not the question
    expect(loadConversations()[0].turns[0].response?.grounded).toBe(true);
    vi.unstubAllGlobals();
  });
});
