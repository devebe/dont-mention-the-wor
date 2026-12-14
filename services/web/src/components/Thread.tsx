import { useEffect, useRef, type ReactNode } from "react";
import { useStyletron } from "baseui";
import type { Conversation } from "../lib/types";
import { EmptyState } from "./EmptyState";
import { Turn } from "./Turn";

const NEAR_BOTTOM = 120; // px: closer than this to the end counts as "following along"

/** The turns of the open conversation. Follows new turns, unless the reader has scrolled up.
 * `header` (the site name) scrolls away with the turns, so it never takes room while reading.
 * `footer` (the question box) sticks to the bottom of the scrolling area, so the turns scroll behind it. */
export function Thread({ conversation, busy, onAsk, header, footer }: { conversation?: Conversation; busy: boolean; onAsk: (q: string) => void; header?: ReactNode; footer?: ReactNode }) {
  const [css, theme] = useStyletron();
  const box = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const turns = conversation?.turns ?? [];
  const last = turns.at(-1);

  useEffect(() => { following.current = true; }, [conversation?.id]);
  useEffect(() => {
    if (following.current) box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [conversation?.id, turns.length, last?.response]);

  const onScroll = () => {
    const el = box.current;
    if (el) following.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM;
  };

  // Screen readers hear the newest answer's status once, not the whole thread.
  const announcement = !last?.response ? (busy ? "Bezig met antwoorden" : "")
    : last.response.error ? last.response.error.message
    : last.response.grounded ? "Antwoord ontvangen, uit de bronnen" : "Niet gevonden in de bronnen";

  return (
    <div ref={box} onScroll={onScroll} className={css({ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column" })}>
      {header}
      <div className={css({ flex: 1, width: "100%", boxSizing: "border-box", maxWidth: `calc(760px + 2 * ${theme.sizing.scale600})`, margin: "0 auto", padding: theme.sizing.scale600 })}>
        {turns.length === 0 ? <EmptyState onAsk={onAsk} disabled={busy} />
          : turns.map((t) => <Turn key={t.id} turn={t} onRetry={busy ? undefined : () => onAsk(t.question)} />)}
        <div aria-live="polite" className={css({ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)" })}>
          {announcement}
        </div>
      </div>
      {footer}
    </div>
  );
}
