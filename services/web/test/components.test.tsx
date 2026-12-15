import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { AI_NOTICE, QuestionForm } from "../src/components/QuestionForm";
import { SiteHeader } from "../src/components/SiteHeader";
import { Turn } from "../src/components/Turn";
import { UsageMeter, usageAlert } from "../src/components/UsageMeter";
import type { Turn as TurnData } from "../src/lib/types";
import { renderWithTheme } from "./render";

const answered: TurnData = {
  id: "t1",
  question: "Wat zegt art. 27?",
  at: "2026-12-12T10:00:00Z",
  response: {
    status: 200, grounded: true, model: "m", seconds: "2.0", search_question: "Wat regelt artikel 27 WOR?",
    answer: "Instemming is nodig [S1]. <img src=x onerror=alert(1)>",
    sources: [{ ref: "S1", node_id: "n", kind: "Article", citation: "art. 27 WOR", url: "https://wetten.overheid.nl/x", excerpt: "De ondernemer behoeft…" }],
    disclaimer: "Niet beoordeeld door een jurist.",
  },
};

describe("Turn", () => {
  it("shows \"- \" lines in an answer as a list, with the source markers still working", () => {
    renderWithTheme(<Turn turn={{ ...answered, response: { ...answered.response!, answer: "Twee punten:\n- een [S1];\n- twee." } }} />);
    const items = screen.getAllByRole("listitem").filter((li) => li.closest("ul"));
    expect(items.map((li) => li.textContent)).toEqual(["een 1;", "twee."]);
    expect(screen.getByRole("button", { name: "bron 1" }).closest("li")).toBe(items[0]);
  });

  it("keeps the waiting pulse for one full second when the reply comes back sooner", () => {
    vi.useFakeTimers();
    try {
      const quick = { ...answered, at: new Date().toISOString() }; // asked just now, answered at once
      renderWithTheme(<Turn turn={quick} fresh />);
      expect(screen.getByText("Bezig met zoeken en antwoorden…")).toBeTruthy();
      expect(screen.queryByText("Niet beoordeeld door een jurist.")).toBeNull();
      act(() => { vi.advanceTimersByTime(1000); });
      expect(screen.queryByText("Bezig met zoeken en antwoorden…")).toBeNull();
      expect(screen.getByText("Niet beoordeeld door een jurist.")).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("opens the steps behind the answer from the time, with the question as understood", () => {
    renderWithTheme(<Turn turn={answered} />);
    const toggle = screen.getByRole("button", { name: "2 s nagedacht" });
    const understood = screen.getByText("Vraag begrepen als: “Wat regelt artikel 27 WOR?”");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(understood.closest("[hidden]")).not.toBeNull(); // closed at first
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(understood.closest("[hidden]")).toBeNull();
    expect(screen.getByText("Gezocht in de bronnen: 1 bron gebruikt")).toBeTruthy();
  });

  it("leaves out the understood-as step when the question was searched as typed", () => {
    renderWithTheme(<Turn turn={{ ...answered, response: { ...answered.response!, search_question: answered.question } }} />);
    expect(screen.queryByText(/Vraag begrepen als/)).toBeNull();
  });

  it("shows the question as a heading, the answer with source links, and the disclaimer", () => {
    const { container } = renderWithTheme(<Turn turn={answered} />);
    expect(screen.getByRole("heading", { level: 3, name: "Wat zegt art. 27?" })).toBeTruthy();
    const marker = screen.getByRole("button", { name: "bron 1" });
    expect(marker.textContent).toBe("1");
    expect(marker.getAttribute("aria-controls")).toBe("t1-S1");
    expect(screen.getByRole("link", { name: "art. 27 WOR" }).getAttribute("target")).toBe("_blank");
    expect(screen.getByText("Niet beoordeeld door een jurist.")).toBeTruthy();
    expect(container.querySelector("img")).toBeNull(); // answer text is never HTML
  });

  it("offers a retry for a failed question, but not for the daily limit", () => {
    const retry = vi.fn();
    const failed = (code: string): TurnData => ({ ...answered, response: { status: 503, error: { code, message: `fout ${code}` }, disclaimer: "d" } });
    const { unmount } = renderWithTheme(<Turn turn={failed("unavailable")} onRetry={retry} />);
    fireEvent.click(screen.getByRole("button", { name: "Opnieuw proberen" }));
    expect(retry).toHaveBeenCalledOnce();
    unmount();
    renderWithTheme(<Turn turn={failed("daily_limit")} onRetry={retry} />);
    expect(screen.queryByRole("button", { name: "Opnieuw proberen" })).toBeNull();
  });
});

describe("AI disclosure (EU AI Act art. 50, ADR 0014)", () => {
  it("tells the user under the question box that they are chatting with an AI system", () => {
    renderWithTheme(<QuestionForm busy={false} onAsk={() => {}} />);
    const notice = screen.getByText(AI_NOTICE);
    expect(notice.textContent).toContain("AI-systeem");
    expect(screen.getByRole("textbox").getAttribute("aria-describedby")).toBe(notice.id);
  });

  it("marks a model-written answer as AI-generated, in words and in the page", () => {
    const { container } = renderWithTheme(<Turn turn={{ ...answered, response: { ...answered.response!, ai_generated: true } }} />);
    expect(container.querySelector('[data-ai-generated="true"]')).not.toBeNull();
    expect(screen.getByText(/Gegenereerd door AI/)).toBeTruthy();
  });

  it("starts the answer with the time it took and the AI badge, above the text", () => {
    const { container } = renderWithTheme(<Turn turn={{ ...answered, response: { ...answered.response!, ai_generated: true } }} />);
    const text = container.textContent ?? "";
    const time = text.indexOf("2 s nagedacht"), badge = text.indexOf("Gegenereerd door AI"), answer = text.indexOf(answered.response!.answer!.slice(0, 20));
    expect(time).toBeGreaterThan(-1);
    expect(time < badge && badge < answer).toBe(true);
  });

  it("treats a grounded answer stored before chat-api 0.6 as AI-generated", () => {
    const { container } = renderWithTheme(<Turn turn={answered} />); // no ai_generated field
    expect(container.querySelector('[data-ai-generated="true"]')).not.toBeNull();
  });

  it("does not mark the fixed 'not found' text as AI-generated", () => {
    const notFound: TurnData = { ...answered, response: { ...answered.response!, grounded: false, ai_generated: false, sources: [], answer: "Niet gevonden." } };
    const { container } = renderWithTheme(<Turn turn={notFound} />);
    expect(container.querySelector('[data-ai-generated="false"]')).not.toBeNull();
    expect(screen.queryByText(/Gegenereerd door AI/)).toBeNull();
  });
});

describe("UsageMeter", () => {
  const at = (used: number, siteUsed = 10) => ({ visitor: { used, limit: 20 }, site: { used: siteUsed, limit: 60 }, per_minute: 4, resets_at: "2026-12-13T00:00:00Z" });

  it("warns only when questions run low (the dot on ☰)", () => {
    expect(usageAlert(null)).toBeNull();
    expect(usageAlert(at(16))).toBeNull();
    expect(usageAlert(at(17))).toBe("Nog 3 vragen vandaag.");
    expect(usageAlert(at(19))).toBe("Nog 1 vraag vandaag.");
    expect(usageAlert(at(20))).toBe("U heeft vandaag geen vragen meer over.");
    expect(usageAlert(at(2, 55))).toBe("De hele site heeft vandaag nog 5 vragen.");
  });

  it("says how many questions are left", () => {
    renderWithTheme(<UsageMeter limits={{ visitor: { used: 3, limit: 20 }, site: { used: 10, limit: 60 }, per_minute: 4, resets_at: "2026-12-13T00:00:00Z" }} />);
    expect(screen.getByText("Nog 17 van 20 vragen vandaag.")).toBeTruthy();
  });
});

describe("SiteHeader", () => {
  it("shows the logo and the conversation's title, with the site name for screen readers", () => {
    renderWithTheme(<SiteHeader title="Instemming bij roosters" />);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Instemming bij roosters");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Raad bij medezeggenschap");
    expect(screen.getByAltText("Raad bij medezeggenschap")).toBeTruthy();
  });

  it("shows no title for a new conversation", () => {
    renderWithTheme(<SiteHeader />);
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
  });
});
