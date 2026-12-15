import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { BaseProvider, LightTheme } from "baseui";
import { Provider as StyletronProvider } from "styletron-react";
import { Client as Styletron } from "styletron-engine-atomic";
import type { ReactElement } from "react";
import { Thread } from "../src/components/Thread";
import type { Conversation, Turn } from "../src/lib/types";

const engine = new Styletron();
const wrap = (ui: ReactElement) => <StyletronProvider value={engine}><BaseProvider theme={LightTheme}>{ui}</BaseProvider></StyletronProvider>;

const asked: Turn = { id: "t1", question: "Wat zegt art. 27?", at: "2026-12-15T10:00:00Z", response: null };
const answered: Turn = { ...asked, response: { status: 200, grounded: true, answer: "Instemming [S1].", sources: [], ai_generated: true, seconds: "2.0" } };
const conv = (turns: Turn[]): Conversation => ({ id: "c1", title: "Art. 27", turns });

describe("Thread scrolling", () => {
  it("scrolls a new question up, then stays put when its answer arrives", () => {
    const scrollTo = vi.fn();
    Element.prototype.scrollTo = scrollTo as unknown as typeof Element.prototype.scrollTo;
    const props = { busy: true, onAsk: () => {} };
    const { rerender } = render(wrap(<Thread conversation={conv([])} {...props} />));
    scrollTo.mockClear();
    rerender(wrap(<Thread conversation={conv([asked])} {...props} />)); // the question is sent
    expect(scrollTo).toHaveBeenCalledTimes(1);
    scrollTo.mockClear();
    rerender(wrap(<Thread conversation={conv([answered])} {...props} busy={false} />)); // the answer arrives
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
