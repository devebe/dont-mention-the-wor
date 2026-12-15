import { useStyletron } from "baseui";
import { splitRefs } from "../lib/answerText";
import { ANSWER_FONT, SANS } from "../theme";

export const sourceAnchor = (turnId: string, ref: string) => `${turnId}-${ref}`;

/** The answer as plain text in Newsreader Light (300; Regular on phones), sized to
 * come close to the x-height of the Public Sans body text (theme.ts; the sources stay in Public Sans), with [S1] markers as round
 * numbered buttons that scroll to the matching source and move focus there. */
export function AnswerText({ answer, turnId }: { answer: string; turnId: string }) {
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
  return (
    <p className={css({ ...theme.typography.ParagraphMedium, ...ANSWER_FONT, whiteSpace: "pre-wrap", marginTop: theme.sizing.scale400 })}>
      {splitRefs(answer).map((part, i) =>
        "ref" in part ? (
          <button key={i} type="button" className={marker} onClick={focusSource(part.ref)}
                  aria-label={`bron ${part.ref.slice(1)}`} aria-controls={sourceAnchor(turnId, part.ref)}>
            {part.ref.slice(1)}
          </button>
        ) : (
          part.text
        ),
      )}
    </p>
  );
}
