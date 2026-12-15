import { useId, useState } from "react";
import { useStyletron } from "baseui";
import { ChevronDown } from "baseui/icon";
import { Banner, KIND as BANNER_KIND, HIERARCHY } from "baseui/banner";
import { Tag, KIND as TAG_KIND } from "baseui/tag";
import { ParagraphSmall } from "baseui/typography";
import { isAiGenerated, type ChatResult, type Turn as TurnData } from "../lib/types";
import { isDark, MOTION, NO_MOTION, QUESTION_BUBBLE } from "../theme";
import { AnswerText } from "./AnswerText";
import { ErrorNotice } from "./ErrorNotice";
import { SourceList } from "./SourceList";

/** One question and what came back: pending, an answer, or an error. */
export function Turn({ turn, onRetry }: { turn: TurnData; onRetry?: () => void }) {
  const [css, theme] = useStyletron();
  const r = turn.response;
  return (
    <section className={css({ marginBottom: theme.sizing.scale1000 })} aria-busy={!r}>
      {/* the question, then 24px to the answer */}
      <div className={css({ display: "flex", flexDirection: "column", alignItems: "flex-end", marginBottom: theme.sizing.scale800 })}>
        <QuestionHeading question={turn.question} />
      </div>
      {!r ? (
        <ParagraphSmall color={theme.colors.contentTertiary}>Bezig met zoeken en antwoorden…</ParagraphSmall>
      ) : r.error ? (
        <ErrorNotice result={r} onRetry={onRetry} />
      ) : (
        // data-ai-generated keeps the machine-readable AI mark (chat-api ai_generated) in the page.
        <div data-ai-generated={String(isAiGenerated(r))}>
          <AnswerHead turn={turn} result={r} />
          <AnswerText answer={r.answer ?? ""} turnId={turn.id} />
          <SourceList sources={r.sources ?? []} turnId={turn.id} />
          <ParagraphSmall color={theme.colors.contentTertiary}>
            {[r.model, new Date(turn.at).toLocaleString("nl-NL")].filter(Boolean).join(" · ")}
          </ParagraphSmall>
        </div>
      )}
      {r?.disclaimer && <Banner kind={BANNER_KIND.warning} hierarchy={HIERARCHY.low}>{r.disclaimer}</Banner>}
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

/** The question as a heading in a speech bubble on the right (all corners round but the bottom right). */
function QuestionHeading({ question }: { question: string }) {
  const [css, theme] = useStyletron();
  return (
    <h3 className={css({
      ...theme.typography.ParagraphMedium,
      margin: 0,
      padding: "8px 12px",
      borderRadius: "16px 16px 0 16px",
      backgroundColor: isDark(theme) ? QUESTION_BUBBLE.dark : QUESTION_BUBBLE.light,
      color: theme.colors.contentPrimary,
      maxWidth: "80%",
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
    })}>{question}</h3>
  );
}
