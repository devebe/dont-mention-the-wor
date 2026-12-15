import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { useStyletron } from "baseui";
import type { Conversation } from "../lib/types";
import { NARROW, useMedia } from "../lib/useMedia";
import { EmptyState } from "./EmptyState";
import { useIconButtonSize } from "./IconButton";
import { floatingHeaderHeight } from "./SidePanel";
import { Turn } from "./Turn";

const ABOVE_WIDE = 16; // px between the top of the screen and a question scrolled up to it

/**
 * The turns of the open conversation.
 * - A new question scrolls up to the top of the screen (smoothly; on phones to just below the side
 *   panel card, which floats top right over where the question bubble sits), with room reserved below it
 *   (`--turn-room`: the visible height above the question box), so the answer appears right under it.
 * - When the answer arrives, nothing scrolls: the reader stays where the answer starts and scrolls on
 *   themselves. Its parts appear one after another (`Turn`'s `fresh`).
 * - Opening a conversation shows its last question at the top.
 * `header` (the site name) scrolls away with the turns, so it never takes room while reading.
 * `footer` (the question box) sticks to the bottom of the scrolling area, so the turns scroll behind it.
 */
export function Thread({ conversation, busy, onAsk, header, footer }: { conversation?: Conversation; busy: boolean; onAsk: (q: string) => void; header?: ReactNode; footer?: ReactNode }) {
  const [css, theme] = useStyletron();
  const box = useRef<HTMLDivElement>(null);
  // On phones the side panel card floats top right, where the question bubble is: stop below it.
  const narrow = useMedia(NARROW);
  const button = useIconButtonSize();
  const ABOVE = narrow ? parseFloat(floatingHeaderHeight(button, narrow)) : ABOVE_WIDE;
  const above = useRef(ABOVE);
  above.current = ABOVE;
  const turns = conversation?.turns ?? [];
  const last = turns.at(-1);
  // Turns seen while their answer was still on the way: their answer is "fresh" once it arrives.
  const waited = useRef(new Set<string>());
  for (const t of turns) if (!t.response) waited.current.add(t.id);

  // The room the newest turn keeps: what is visible between the top and the question box.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const footerHeight = (el.lastElementChild as HTMLElement | null)?.offsetHeight ?? 0;
      el.style.setProperty("--turn-room", `${Math.max(0, el.clientHeight - footerHeight - above.current - 2 * 24)}px`);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return; // old browsers and tests: measured once
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.lastElementChild) observer.observe(el.lastElementChild);
    return () => observer.disconnect();
  }, [ABOVE]);

  /** Scroll so the newest question sits ABOVE px under the top (below the card on phones). */
  const toLastQuestion = (behavior: ScrollBehavior) => {
    const el = box.current;
    const section = [...(el?.querySelectorAll<HTMLElement>("[data-turn]") ?? [])].at(-1);
    if (!el || !section) return;
    const top = section.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - above.current;
    el.scrollTo({ top: Math.max(0, top), behavior });
  };
  const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  // Opening a conversation: its last question at the top, at once.
  useLayoutEffect(() => { toLastQuestion("auto"); }, [conversation?.id]);
  // A new question: up to the top, smoothly. The answer arriving later does not scroll.
  const count = useRef(turns.length);
  useEffect(() => {
    const added = turns.length > count.current;
    count.current = turns.length;
    if (added) toLastQuestion(reduced() ? "auto" : "smooth");
  }, [turns.length]);

  // Screen readers hear the newest answer's status once, not the whole thread.
  const announcement = !last?.response ? (busy ? "Bezig met antwoorden" : "")
    : last.response.error ? last.response.error.message
    : last.response.grounded ? "Antwoord ontvangen, uit de bronnen" : "Niet gevonden in de bronnen";

  return (
    <div ref={box} className={css({ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column" })}>
      {header}
      <div className={css({ flex: 1, width: "100%", boxSizing: "border-box", maxWidth: `calc(760px + 2 * ${theme.sizing.scale600})`, margin: "0 auto", padding: theme.sizing.scale600 })}>
        {turns.length === 0 ? <EmptyState onAsk={onAsk} disabled={busy} />
          : turns.map((t) => (
              <Turn key={t.id} turn={t} onRetry={busy ? undefined : () => onAsk(t.question)}
                    fresh={!!t.response && waited.current.has(t.id)} last={t === last} />
            ))}
        <div aria-live="polite" className={css({ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)" })}>
          {announcement}
        </div>
      </div>
      {footer}
    </div>
  );
}
