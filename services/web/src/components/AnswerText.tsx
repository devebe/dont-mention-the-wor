import { useStyletron } from "baseui";
import { StyledLink } from "baseui/link";
import { splitRefs } from "../lib/answerText";
import { Citation } from "./Citation";
import { ANSWER_FONT } from "../theme";

export const sourceAnchor = (turnId: string, ref: string) => `${turnId}-${ref}`;

/** The answer as plain text in Newsreader Light (300), sized to
 * come close to the x-height of the Public Sans body text (theme.ts; the sources stay in Public Sans), with [S1] markers as links that move focus to the matching source. */
export function AnswerText({ answer, turnId }: { answer: string; turnId: string }) {
  const [css, theme] = useStyletron();
  const focusSource = (ref: string) => (e: React.MouseEvent) => {
    const target = document.getElementById(sourceAnchor(turnId, ref));
    if (!target) return;
    e.preventDefault();
    target.scrollIntoView({ block: "nearest", behavior: "smooth" });
    target.focus({ preventScroll: true });
  };
  return (
    <p className={css({ ...theme.typography.ParagraphMedium, ...ANSWER_FONT, whiteSpace: "pre-wrap", marginTop: theme.sizing.scale400 })}>
      {splitRefs(answer).map((part, i) =>
        "ref" in part ? (
          <sup key={i}>
            <Citation>
              <StyledLink href={`#${sourceAnchor(turnId, part.ref)}`} onClick={focusSource(part.ref)} aria-label={`bron ${part.ref.slice(1)}`}>
                [{part.ref.slice(1)}]
              </StyledLink>
            </Citation>
          </sup>
        ) : (
          part.text
        ),
      )}
    </p>
  );
}
