import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { FormControl } from "baseui/form-control";
import { Textarea } from "baseui/textarea";
import { MAX_QUESTION, MIN_QUESTION } from "../lib/chatClient";
import type { Limits } from "../lib/types";
import { UsageMeter } from "./UsageMeter";

/** The question box. Enter sends, Shift+Enter adds a line; focus comes back after an answer. */
export function QuestionForm({ busy, limits, onAsk }: { busy: boolean; limits: Limits | null; onAsk: (q: string) => void }) {
  const [css, theme] = useStyletron();
  const [question, setQuestion] = useState("");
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
          caption={near ? `${question.length} / ${MAX_QUESTION} tekens` : "Enter = versturen, Shift+Enter = nieuwe regel"}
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
            />
            <Button type="submit" isLoading={busy} disabled={question.trim().length < MIN_QUESTION}>Vraag stellen</Button>
          </div>
        </FormControl>
        {limits && <UsageMeter limits={limits} />}
      </div>
    </form>
  );
}
