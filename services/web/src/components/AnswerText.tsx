import { useStyletron } from "baseui";
import { splitBlocks, splitRefs } from "../lib/answerText";
import { ANSWER_FONT, reveal, SANS } from "../theme";

export const sourceAnchor = (turnId: string, ref: string) => `${turnId}-${ref}`;

/** The answer as plain text in Newsreader Light (300; Regular on phones), sized to
 * come close to the x-height of the Fira Sans body text (theme.ts; the sources stay in Fira Sans), with [S1] markers as round
 * numbered buttons that scroll to the matching source and move focus there. Lines starting "- " become a
 * real list (`<ul>`): 8px indent, a 6px round bullet, 8px between the bullet and the text. */
const BULLET = 6; // px, the round bullet of a list item
const BULLET_INDENT = 8; // px from the text's left edge to the bullet
const BULLET_GAP = 8; // px from the bullet to the item's text

/** How many steps the answer's parts take when they appear one by one: one per paragraph and per list item. */
export function answerSteps(answer: string): number {
  return splitBlocks(answer).reduce((n, block) => n + (block.kind === "list" ? block.items.length : 1), 0);
}

/** `revealFrom`: for an answer that has just arrived, the step its first part appears at (see `reveal`). */
export function AnswerText({ answer, turnId, revealFrom }: { answer: string; turnId: string; revealFrom?: number }) {
  const [css, theme] = useStyletron();
  const focusSource = (ref: string) => () => {
    const target = document.getElementById(sourceAnchor(turnId, ref));
    if (!target) return;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    target.focus({ preventScroll: true });
  };
  // Fully round: a 24px circle for one digit (the minimum target size), a pill for two. It fits the
  // answer's line height (26px; 24.5px on phones), and "middle" centres it on the serif text's x-height.
  const marker = css({
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: "24px",
    height: "24px",
    padding: "0 7px",
    margin: "0 2px",
    verticalAlign: "middle",
    boxSizing: "border-box",
    border: "none",
    borderRadius: "999px",
    backgroundColor: theme.colors.backgroundTertiary,
    color: theme.colors.contentPrimary,
    fontFamily: SANS,
    fontVariantNumeric: "tabular-nums",
    fontWeight: 500,
    fontSize: "12px",
    letterSpacing: 0,
    lineHeight: 1,
    position: "relative",
    // On phones the tappable area grows to 44×44px around the 24px marker, without moving the text.
    // and the number is PHONE_SHRINK (1px) smaller, like all text.
    "@media (max-width: 767px)": { fontSize: "11px", "::after": { content: "\"\"", position: "absolute", top: "50%", left: "50%", width: "44px", height: "44px", transform: "translate(-50%, -50%)" } },
    cursor: "pointer",
    ":hover": { backgroundColor: theme.colors.backgroundInversePrimary, color: theme.colors.contentInversePrimary },
    ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "1px" },
  });
  const inline = (text: string) => splitRefs(text).map((part, i) =>
        "ref" in part ? (
          <button key={i} type="button" className={marker} onClick={focusSource(part.ref)}
                  aria-label={`bron ${part.ref.slice(1)}`} aria-controls={sourceAnchor(turnId, part.ref)}>
            {part.ref.slice(1)}
          </button>
        ) : (
          part.text
        ),
  );
  const item = css({
    position: "relative", paddingLeft: `${BULLET_INDENT + BULLET + BULLET_GAP}px`,
    // the bullet: a 6px circle, 8px in, centred on the line (lh = this line's height)
    "::before": {
      content: '""', position: "absolute", left: `${BULLET_INDENT}px`, top: `calc(0.5lh - ${BULLET / 2}px)`,
      width: `${BULLET}px`, height: `${BULLET}px`, borderRadius: "50%", backgroundColor: "currentColor",
    },
  });
  // Each paragraph and each list item is one step; a fresh answer shows them one after another.
  let step = revealFrom ?? 0;
  const appear = () => (revealFrom === undefined ? {} : reveal(step++));
  return (
    <div className={css({ ...theme.typography.ParagraphMedium, ...ANSWER_FONT, marginTop: theme.sizing.scale400 })}>
      {splitBlocks(answer).map((block, b) =>
        block.kind === "list" ? (
          <ul key={b} className={css({
            listStyle: "none", padding: 0,
            // after a blank line a line of space, like a paragraph; right under its intro 8px, for balance
            margin: `${block.spaced ? "1lh" : theme.sizing.scale300} 0 0`,
          })}>
            {block.items.map((text, i) => <li key={i} className={`${item} ${css(appear())}`}>{inline(text)}</li>)}
          </ul>
        ) : (
          <p key={b} className={css({ margin: `${block.spaced ? "1lh" : 0} 0 0`, whiteSpace: "pre-wrap", ...appear() })}>{inline(block.text)}</p>
        ),
      )}
    </div>
  );
}
