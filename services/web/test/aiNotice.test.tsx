import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { AI_NOTICE, QuestionForm } from "../src/components/QuestionForm";
import { renderWithTheme } from "./render";

describe("AI notice under the question box (EU AI Act art. 50, ADR 0014)", () => {
  it("is one short line, read out with the question box", () => {
    renderWithTheme(<QuestionForm busy={false} onAsk={() => {}} />);
    const notice = screen.getByText(AI_NOTICE);
    expect(AI_NOTICE.length).toBeLessThanOrEqual(40); // with "Meer uitleg", one line on a 320px phone
    expect(screen.getByRole("textbox").getAttribute("aria-describedby")).toBe(notice.id);
  });

  it("opens the full explanation from 'Meer uitleg' without sending a question", async () => {
    const onAsk = vi.fn();
    renderWithTheme(<QuestionForm busy={false} onAsk={onAsk} />);
    fireEvent.click(screen.getByRole("button", { name: "Meer uitleg" }));
    expect(await screen.findByText(/geschreven door een taalmodel/)).toBeTruthy();
    expect(screen.getByText(/geen\s+juridisch advies/)).toBeTruthy();
    expect(onAsk).not.toHaveBeenCalled();
  });
});

describe("QuestionForm caption", () => {
  it("shows no keyboard hint, only the counter near the limit", () => {
    renderWithTheme(<QuestionForm busy={false} onAsk={() => {}} />);
    expect(screen.queryByText(/Enter = versturen/)).toBeNull();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "x".repeat(950) } });
    expect(screen.getByText("950 / 1000 tekens")).toBeTruthy();
  });
});
