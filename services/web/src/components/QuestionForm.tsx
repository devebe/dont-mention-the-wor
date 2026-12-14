import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { FormControl } from "baseui/form-control";
import { Textarea } from "baseui/textarea";
import { MAX_QUESTION, MIN_QUESTION } from "../lib/chatClient";
import { AiNoticeDialog } from "./AiNoticeDialog";

/** The AI notice under the question box (EU AI Act art. 50 lid 1, ADR 0014): one line, visible before
 * the first question, never dismissible, read out with the question box by screen readers. "Meer
 * uitleg" opens the full text (AiNoticeDialog). Keep it short enough for one line on a 320px phone. */
export const AI_NOTICE = "U chat met een AI-systeem.";
const AI_NOTICE_ID = "ai-notice";

/** The question box. Enter sends, Shift+Enter adds a line; focus comes back after an answer. */
export function QuestionForm({ busy, onAsk }: { busy: boolean; onAsk: (q: string) => void }) {
  const [css, theme] = useStyletron();
  const [question, setQuestion] = useState("");
  const [aboutOpen, setAboutOpen] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const wasBusy = useRef(busy);
  useEffect(() => {
    if (wasBusy.current && !busy) input.current?.focus();
    wasBusy.current = busy;
  }, [busy]);

  const send = () => {
    const q = question.trim();
    if (busy || q.length < MIN_QUESTION) return;
    onAsk(q);
    setQuestion("");
  };
  const submit = (e: FormEvent) => { e.preventDefault(); send(); };
  const near = question.length > MAX_QUESTION - 100;

  return (
    <form onSubmit={submit} className={css({ padding: `${theme.sizing.scale500} ${theme.sizing.scale600}`, borderTop: `1px solid ${theme.colors.borderOpaque}` })}>
      <div className={css({ maxWidth: "760px", margin: "0 auto" })}>
        <FormControl
          label="Uw vraag over de WOR"
          caption={near ? `${question.length} / ${MAX_QUESTION} tekens` : undefined}
          overrides={{ ControlContainer: { style: { marginBottom: 0 } } }}
        >
          <div className={css({ display: "flex", gap: theme.sizing.scale400, alignItems: "flex-end" })}>
            <Textarea
              inputRef={input as RefObject<HTMLTextAreaElement>}
              value={question}
              onChange={(e) => setQuestion((e.target as HTMLTextAreaElement).value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="Bijvoorbeeld: Wanneer heeft de ondernemingsraad instemmingsrecht?"
              maxLength={MAX_QUESTION}
              rows={2}
              overrides={{ Input: { props: { "aria-describedby": AI_NOTICE_ID } } }}
            />
            <Button type="submit" isLoading={busy} disabled={question.trim().length < MIN_QUESTION}>Vraag stellen</Button>
          </div>
        </FormControl>
        <p className={css({ ...theme.typography.ParagraphXSmall, color: theme.colors.contentSecondary, margin: `${theme.sizing.scale300} 0 0`, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" })}>
          <span id={AI_NOTICE_ID}>{AI_NOTICE}</span>{" "}
          <button type="button" onClick={() => setAboutOpen(true)} aria-haspopup="dialog" className={css({
            ...theme.typography.ParagraphXSmall, color: theme.colors.contentPrimary, textDecoration: "underline",
            background: "none", border: 0, padding: 0, cursor: "pointer",
          })}>Meer uitleg</button>
        </p>
        <AiNoticeDialog isOpen={aboutOpen} onClose={() => setAboutOpen(false)} />
      </div>
    </form>
  );
}
