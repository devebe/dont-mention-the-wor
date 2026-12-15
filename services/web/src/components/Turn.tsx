import { useEffect, useId, useState } from "react";
import { useStyletron } from "baseui";
import { ChevronDown } from "baseui/icon";
import { Banner, KIND as BANNER_KIND, HIERARCHY } from "baseui/banner";
import { Tag, KIND as TAG_KIND } from "baseui/tag";
import { ParagraphSmall } from "baseui/typography";
import { isAiGenerated, type ChatResult, type Turn as TurnData } from "../lib/types";
import { isDark, MOTION, NO_MOTION, QUESTION_BUBBLE, reveal } from "../theme";
import { AnswerText, answerSteps } from "./AnswerText";
import { ErrorNotice } from "./ErrorNotice";
import { SourceList } from "./SourceList";

/**
 * One question and what came back: pending, an answer, or an error.
 * `fresh`: the answer arrived while the page was open, so its parts appear one after another (`reveal`):
 * the time and AI badge, each paragraph and list item, the sources, the disclaimer. Saved answers show at once.
 * `last`: the newest turn; it is at least `--turn-room` tall (set by `Thread`), so its question can sit at
 * the top of the screen while the answer is still on its way.
 */
export function Turn({ turn, onRetry, fresh = false, last = false }: { turn: TurnData; onRetry?: () => void; fresh?: boolean; last?: boolean }) {
  const [css, theme] = useStyletron();
  // The waiting pulse always runs one full PULSE_MS from the question, also when the reply is quicker
  // (an error usually is): until then the reply is held back, then shown.
  const heldFor = turn.response && fresh ? Date.parse(turn.at) + PULSE_MS - Date.now() : 0;
  const [, rerender] = useState(0);
  useEffect(() => {
    if (heldFor <= 0) return;
    const timer = setTimeout(() => rerender((n) => n + 1), heldFor);
    return () => clearTimeout(timer);
  }, [heldFor > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = heldFor > 0 ? null : turn.response;
  const appear = (step: number) => css(fresh ? reveal(step) : {});
  const steps = 1 + answerSteps(r?.answer ?? ""); // the head, then the answer's parts
  return (
    <section data-turn className={css({ marginBottom: theme.sizing.scale1000, minHeight: last ? "var(--turn-room, 0px)" : undefined })} aria-busy={!r}>
      {/* the question, then 24px to the answer */}
      <div className={css({ display: "flex", flexDirection: "column", alignItems: "flex-end", marginBottom: theme.sizing.scale800 })}>
        <QuestionHeading question={turn.question} />
      </div>
      {!r ? (
        <ParagraphSmall color={theme.colors.contentTertiary} overrides={{ Block: { style: WAITING } }}>Bezig met zoeken en antwoorden…</ParagraphSmall>
      ) : r.error ? (
        <div className={appear(0)}><ErrorNotice result={r} onRetry={onRetry} /></div>
      ) : (
        // data-ai-generated keeps the machine-readable AI mark (chat-api ai_generated) in the page.
        <div data-ai-generated={String(isAiGenerated(r))}>
          <div className={appear(0)}><AnswerHead turn={turn} result={r} /></div>
          <AnswerText answer={r.answer ?? ""} turnId={turn.id} revealFrom={fresh ? 1 : undefined} />
          <div className={appear(steps)}>
            <SourceList sources={r.sources ?? []} turnId={turn.id} />
            <ParagraphSmall color={theme.colors.contentTertiary}>
              {[r.model, new Date(turn.at).toLocaleString("nl-NL")].filter(Boolean).join(" · ")}
            </ParagraphSmall>
          </div>
        </div>
      )}
      {r?.disclaimer && <div className={appear(r.error ? 1 : steps + 1)}><Banner kind={BANNER_KIND.warning} hierarchy={HIERARCHY.low}>{r.disclaimer}</Banner></div>}
    </section>
  );
}

/**
 * The line above every answer: how long it took ("12 s nagedacht", measured in the browser), then the
 * "Gegenereerd door AI" badge (EU AI Act art. 50, ADR 0014); on phones the badge sits at the right end.
 * The time is a button that opens the steps behind the answer (`AnswerSteps`); for conversations saved
 * without a time it reads "Stappen".
 */
function AnswerHead({ turn, result }: { turn: TurnData; result: ChatResult }) {
  const [css, theme] = useStyletron();
  const [open, setOpen] = useState(false);
  const stepsId = useId();
  // Base Web cuts tag text off with "…" at a fixed width; this one is short, so it shows in full.
  // On phones, marginLeft auto pushes it to the right end, also when the time is missing.
  const tag = { Root: { style: { marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0, [PHONE]: { marginLeft: "auto" } } }, Text: { style: { maxWidth: "none" } } };
  const seconds = result.seconds;
  return (
    <div className={css({ marginBottom: theme.sizing.scale600 })}>
      {/* "baseline": the time (larger) and the badge text sit on one line of type, not just centred boxes. */}
      <div className={css({ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: theme.sizing.scale300 })}>
        <button type="button" aria-expanded={open} aria-controls={stepsId} onClick={() => setOpen(!open)} className={css({
          ...theme.typography.LabelMedium, color: theme.colors.contentTertiary, whiteSpace: "nowrap",
          display: "inline-flex", alignItems: "baseline", gap: "2px",
          background: "none", border: "none", padding: 0, margin: 0, cursor: "pointer",
          ":hover": { color: theme.colors.contentPrimary },
          ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "2px", borderRadius: "4px" },
          // the 44px touch target on phones, without making the line taller
          position: "relative", [PHONE]: { "::after": { content: '""', position: "absolute", inset: "-12px -8px" } },
        })}>
          {seconds ? `${Number(seconds).toLocaleString("nl-NL", { maximumFractionDigits: 0 })} s nagedacht` : "Stappen"}
          <ChevronDown size={16} aria-hidden="true" className={css({
            alignSelf: "center", transform: open ? "rotate(180deg)" : "none",
            transitionProperty: "transform", ...MOTION, ...NO_MOTION,
          })} />
        </button>
        {isAiGenerated(result) && <Tag closeable={false} kind={TAG_KIND.neutral} overrides={tag}>Gegenereerd door AI</Tag>}
      </div>
      <div id={stepsId} hidden={!open}>
        <AnswerSteps turn={turn} result={result} />
      </div>
    </div>
  );
}

/**
 * What happened between the question and the answer, only as far as the response shows it: the question
 * as understood when a follow-up was rewritten (`search_question`), the search with how many sources the
 * answer uses, and who wrote it. Nothing is guessed: a step without data is left out.
 */
function AnswerSteps({ turn, result }: { turn: TurnData; result: ChatResult }) {
  const [css, theme] = useStyletron();
  const used = result.sources?.length ?? 0;
  const steps = [
    result.search_question && result.search_question !== turn.question && `Vraag begrepen als: “${result.search_question}”`,
    result.grounded
      ? `Gezocht in de bronnen: ${used === 1 ? "1 bron" : `${used} bronnen`} gebruikt`
      : "Gezocht in de bronnen: niets gevonden dat de vraag beantwoordt",
    isAiGenerated(result) && "Antwoord geschreven door een AI-taalmodel, met de bron bij elke bewering",
  ].filter((s): s is string => !!s);
  return (
    <ol className={css({
      ...theme.typography.ParagraphSmall, color: theme.colors.contentTertiary,
      listStyle: "none", margin: `${theme.sizing.scale400} 0 0`, padding: `0 0 0 ${theme.sizing.scale500}`,
      borderLeft: `2px solid ${theme.colors.backgroundTertiary}`,
      display: "flex", flexDirection: "column", gap: theme.sizing.scale200,
    })}>
      {steps.map((step) => <li key={step} className={css({ overflowWrap: "anywhere" })}>{step}</li>)}
    </ol>
  );
}

const PHONE = "@media (max-width: 767px)"; // the NARROW breakpoint

/** "Bezig met zoeken en antwoorden…" pulses once a second while the answer is on its way (at least
 * one full pulse, see `Turn`); still with reduced motion. */
const PULSE_MS = 1000;
const WAITING = {
  animationName: { "0%, 100%": { opacity: 1 }, "50%": { opacity: 0.45 } },
  animationDuration: `${PULSE_MS}ms`, animationTimingFunction: "ease-in-out", animationIterationCount: "infinite",
  "@media (prefers-reduced-motion: reduce)": { animationName: "none" },
} as const;

const TAIL = 8; // px, the bubble's tail: as wide as it is high, so its point is 45°

/**
 * The question as a heading in a speech bubble on the right: all corners round but the bottom right,
 * which runs out into a tail with a 45° point (`TAIL` wide and high), its tip on the column's right edge.
 */
function QuestionHeading({ question }: { question: string }) {
  const [css, theme] = useStyletron();
  const fill = isDark(theme) ? QUESTION_BUBBLE.dark : QUESTION_BUBBLE.light;
  return (
    <h3 className={css({
      ...theme.typography.ParagraphMedium,
      margin: `0 ${TAIL}px 0 0`, // room for the tail, so its tip ends where the bubble used to
      position: "relative",
      padding: "8px 12px",
      borderRadius: "16px 16px 0 16px",
      backgroundColor: fill,
      color: theme.colors.contentPrimary,
      maxWidth: "80%",
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
      // the tail: a right triangle on the bottom edge, flat along it and 45° from its tip back up to the bubble
      "::after": {
        content: '""', position: "absolute", right: `-${TAIL}px`, bottom: 0, width: `${TAIL}px`, height: `${TAIL}px`,
        backgroundColor: fill, clipPath: "polygon(0 0, 100% 100%, 0 100%)",
      },
    })}>{question}</h3>
  );
}
