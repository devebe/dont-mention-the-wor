import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { AI_NOTICE, PLACEHOLDER, QuestionForm } from "../src/components/QuestionForm";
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

describe("QuestionForm send button", () => {
  it("is an icon button inside the box, enabled once the question is long enough", () => {
    const onAsk = vi.fn();
    renderWithTheme(<QuestionForm busy={false} onAsk={onAsk} />);
    const box = screen.getByRole("textbox");
    const sendButton = screen.getByRole("button", { name: "Vraag stellen" });
    expect(box.parentElement!.contains(sendButton)).toBe(true);
    expect(sendButton.textContent).toBe(""); // icon only, named by aria-label
    expect(box.getAttribute("rows")).toBe("1");
    expect(box.getAttribute("placeholder")).toBe(PLACEHOLDER);
    expect(PLACEHOLDER.length).toBeLessThanOrEqual(30); // one line on a 320px phone, beside the button
    expect((sendButton as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(box, { target: { value: "Wat is instemmingsrecht?" } });
    fireEvent.click(sendButton);
    expect(onAsk).toHaveBeenCalledWith("Wat is instemmingsrecht?");
  });
});

describe("QuestionForm layout", () => {
  it("moves the send button below the text past 2 lines, and back at 1 line", () => {
    // jsdom does not lay out text: fake the measured height (24px a line) from the length.
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight");
    Object.defineProperty(HTMLTextAreaElement.prototype, "scrollHeight", {
      configurable: true,
      get(this: HTMLTextAreaElement) { return this.value.length > 100 ? 72 : this.value.length > 50 ? 48 : 24; },
    });
    try {
      renderWithTheme(<QuestionForm busy={false} onAsk={() => {}} />);
      const box = screen.getByRole("textbox");
      fireEvent.change(box, { target: { value: "x".repeat(60) } }); // 2 lines: still beside
      expect(box.hasAttribute("data-stacked")).toBe(false);
      fireEvent.change(box, { target: { value: "x".repeat(120) } }); // 3 lines: below
      expect(box.hasAttribute("data-stacked")).toBe(true);
      fireEvent.change(box, { target: { value: "x".repeat(60) } }); // 2 lines: stays below (no flipping)
      expect(box.hasAttribute("data-stacked")).toBe(true);
      fireEvent.change(box, { target: { value: "kort" } }); // 1 line: beside again
      expect(box.hasAttribute("data-stacked")).toBe(false);
    } finally {
      delete (HTMLTextAreaElement.prototype as { scrollHeight?: number }).scrollHeight;
      if (original) Object.defineProperty(HTMLElement.prototype, "scrollHeight", original);
    }
  });
});

describe("QuestionForm height", () => {
  it("grows to at most 4 lines, then scrolls inside", () => {
    Object.defineProperty(HTMLTextAreaElement.prototype, "scrollHeight", { configurable: true, get: () => 10 * 24 }); // 10 lines of text
    try {
      renderWithTheme(<QuestionForm busy={false} onAsk={() => {}} />);
      const box = screen.getByRole("textbox") as HTMLTextAreaElement;
      fireEvent.change(box, { target: { value: "x".repeat(500) } });
      expect(box.style.height).toBe(`${4 * 24}px`);
    } finally {
      delete (HTMLTextAreaElement.prototype as { scrollHeight?: number }).scrollHeight;
    }
  });
});
