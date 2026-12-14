import { useStyletron } from "baseui";
import { Banner, KIND as BANNER_KIND, HIERARCHY } from "baseui/banner";
import { Tag, KIND as TAG_KIND } from "baseui/tag";
import { ParagraphSmall } from "baseui/typography";
import { isAiGenerated, type Turn as TurnData } from "../lib/types";
import { isDark, QUESTION_BUBBLE } from "../theme";
import { AnswerText } from "./AnswerText";
import { ErrorNotice } from "./ErrorNotice";
import { SourceList } from "./SourceList";

/** One question and what came back: pending, an answer, or an error. */
export function Turn({ turn, onRetry }: { turn: TurnData; onRetry?: () => void }) {
  const [css, theme] = useStyletron();
  const r = turn.response;
  return (
    <section className={css({ marginBottom: theme.sizing.scale1000 })} aria-busy={!r}>
      <div className={css({ display: "flex", flexDirection: "column", alignItems: "flex-end", marginBottom: theme.sizing.scale500 })}>
        <QuestionHeading question={turn.question} />
        {r?.search_question && r.search_question !== turn.question && (
          <ParagraphSmall margin="4px 0 0" color={theme.colors.contentTertiary}>Begrepen als: {r.search_question}</ParagraphSmall>
        )}
      </div>
      {!r ? (
        <ParagraphSmall color={theme.colors.contentTertiary}>Bezig met zoeken en antwoorden…</ParagraphSmall>
      ) : r.error ? (
        <ErrorNotice result={r} onRetry={onRetry} />
      ) : (
        // data-ai-generated keeps the machine-readable AI mark (chat-api ai_generated) in the page.
        <div data-ai-generated={String(isAiGenerated(r))}>
          <Tag closeable={false} kind={r.grounded ? TAG_KIND.green : TAG_KIND.yellow}>
            {r.grounded ? "Uit de bronnen" : "Niet gevonden in de bronnen"}
          </Tag>
          <AnswerText answer={r.answer ?? ""} turnId={turn.id} />
          <SourceList sources={r.sources ?? []} turnId={turn.id} />
          <ParagraphSmall color={theme.colors.contentTertiary}>
            {[isAiGenerated(r) && "Gegenereerd door AI", r.model, r.seconds && `${r.seconds} s`, new Date(turn.at).toLocaleString("nl-NL")].filter(Boolean).join(" · ")}
          </ParagraphSmall>
        </div>
      )}
      {r?.disclaimer && <Banner kind={BANNER_KIND.warning} hierarchy={HIERARCHY.low}>{r.disclaimer}</Banner>}
    </section>
  );
}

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
