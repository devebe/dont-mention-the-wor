import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { ConversationList } from "../src/components/ConversationList";
import { Turn } from "../src/components/Turn";
import { UsageMeter } from "../src/components/UsageMeter";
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
  it("shows the question as a heading, the answer with source links, and the disclaimer", () => {
    const { container } = renderWithTheme(<Turn turn={answered} />);
    expect(screen.getByRole("heading", { level: 3, name: "Wat zegt art. 27?" })).toBeTruthy();
    expect(screen.getByText("Begrepen als: Wat regelt artikel 27 WOR?")).toBeTruthy();
    expect(screen.getByRole("link", { name: "bron 1" }).getAttribute("href")).toBe("#t1-S1");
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

describe("ConversationList", () => {
  it("deletes a conversation only after confirming it by name", () => {
    const onDelete = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderWithTheme(<ConversationList conversations={[{ id: "c1", title: "Roosters", turns: [answered] }]} currentId="c1"
                                      onSelect={() => {}} onNew={() => {}} onDelete={onDelete} />);
    const del = screen.getByRole("button", { name: '"Roosters" verwijderen' });
    fireEvent.click(del);
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(del);
    expect(confirm.mock.calls[1][0]).toContain("Roosters");
    expect(onDelete).toHaveBeenCalledWith("c1");
  });
});

describe("UsageMeter", () => {
  it("says how many questions are left", () => {
    renderWithTheme(<UsageMeter limits={{ visitor: { used: 3, limit: 20 }, site: { used: 10, limit: 60 }, per_minute: 4, resets_at: "2026-12-13T00:00:00Z" }} />);
    expect(screen.getByText("Nog 17 van 20 vragen vandaag.")).toBeTruthy();
  });
});
