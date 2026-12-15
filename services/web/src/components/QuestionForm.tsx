import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { useStyletron } from "baseui";
import { Button, SIZE } from "baseui/button";
import { Icon, type IconProps } from "baseui/icon";
import { MAX_QUESTION, MIN_QUESTION } from "../lib/chatClient";
import { corners, outlineColor } from "../theme";
import { AiNoticeDialog } from "./AiNoticeDialog";

/** The AI notice under the question box (EU AI Act art. 50 lid 1, ADR 0014): one line, visible before
 * the first question, never dismissible, read out with the question box by screen readers. "Meer
 * uitleg" opens the full text (AiNoticeDialog). Keep it short enough for one line on a 320px phone. */
export const AI_NOTICE = "U chat met een AI-systeem.";
const AI_NOTICE_ID = "ai-notice";
/** Short enough for one line on a 320px phone, beside the send button. */
export const PLACEHOLDER = "Stel een vraag";

/** The box grows with the text up to this many lines, then scrolls. */
export const MAX_LINES = 4;
/** Past this many lines the send button moves below the text. */
export const STACK_AFTER = 2;
const LINE = 24; // px: 16px text (no zoom on iPhone focus) at 1.5 line height
const SEND = 36; // px: the send button
const SEND_PHONE = 44; // px: on phones, the touch target size
const BORDER = 1; // px: the box's outline when idle; on focus a 1px inner shadow makes it 2px, without moving anything
const INSET = 4; // px: space between the send button and the box's border
/** Concentric corners: the box's radius minus what lies between its edge and the button. */
/** The box's corners: between the theme's control (8px) and card (16px) radius. */
const BOX_RADIUS = "12px";
const SEND_RADIUS = `${Number.parseFloat(BOX_RADIUS) - BORDER - INSET}px`; // 12 − 1 − 4 = 7px
const PHONE = "@media (max-width: 767px)"; // = NARROW in lib/useMedia

/**
 * The question box: one line that grows while typing (up to MAX_LINES), with a round arrow-up send
 * button inside the box, bottom right. No visible label; a short placeholder while empty; screen
 * readers get the name from aria-label. Enter sends, Shift+Enter adds a line; focus comes back after an
 * answer. On phones the box spans the full width. Sticky at the bottom of the thread (Thread's
 * `footer`), on a background that fades in from the top: colour 0% → 100%, blur none → 32px.
 */
export function QuestionForm({ busy, onAsk }: { busy: boolean; onAsk: (q: string) => void }) {
  const [css, theme] = useStyletron();
  const [question, setQuestion] = useState("");
  const [aboutOpen, setAboutOpen] = useState(false);
  // Past STACK_AFTER lines the send button moves below the text, so the text gets the full width.
  const [stacked, setStacked] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const wasBusy = useRef(busy);
  useEffect(() => {
    if (wasBusy.current && !busy) input.current?.focus();
    wasBusy.current = busy;
  }, [busy]);

  // Grow with the text: measure the content, cap at MAX_LINES (then the box scrolls); empty is one line.
  // Then place the button: below the text past STACK_AFTER lines; back beside it only at one line (the
  // wider text could otherwise fit in fewer lines and flip the layout back and forth while typing).
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    const content = el.scrollHeight;
    el.style.height = `${Math.min(Math.max(content, LINE), LINE * MAX_LINES)}px`;
    const lines = Math.round(content / LINE);
    if (!question) { if (stacked) setStacked(false); } // empty: always beside, whatever the placeholder measures
    else if (!stacked && lines > STACK_AFTER) setStacked(true);
    else if (stacked && lines <= 1) setStacked(false);
  }, [question, stacked]);

  const send = () => {
    const q = question.trim();
    if (busy || q.length < MIN_QUESTION) return;
    onAsk(q);
    setQuestion("");
  };
  const submit = (e: FormEvent) => { e.preventDefault(); send(); };
  const near = question.length > MAX_QUESTION - 100;
  const tooShort = question.trim().length < MIN_QUESTION;

  return (
    <form onSubmit={submit} className={css({
      // Sticks to the bottom of the thread's scrolling area; the turns scroll behind it. Both the colour
      // and the blur fade in from top to bottom: the page colour from 0% to 100% opacity, and a blur
      // layer (::before, behind the content) masked from none to the full 32px.
      position: "sticky", bottom: 0, zIndex: 1, flexShrink: 0,
      backgroundImage: `linear-gradient(to bottom, transparent, ${theme.colors.backgroundPrimary})`,
      "::before": {
        content: "\"\"", position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: -1, pointerEvents: "none",
        backdropFilter: "blur(32px)", WebkitBackdropFilter: "blur(32px)",
        maskImage: "linear-gradient(to bottom, transparent, black)", WebkitMaskImage: "linear-gradient(to bottom, transparent, black)",
      },
      padding: `${theme.sizing.scale500} ${theme.sizing.scale600}`,
      [PHONE]: { padding: `${theme.sizing.scale300} ${theme.sizing.scale300}` },
    })}>
      <div className={css({ maxWidth: "760px", margin: "0 auto", [PHONE]: { maxWidth: "none" } })}>
        <div
          onClick={() => input.current?.focus()}
          className={css({
            display: "flex", flexDirection: stacked ? "column" : "row", alignItems: stacked ? "stretch" : "flex-end",
            gap: theme.sizing.scale300, cursor: "text", // 8px between the text and the button, beside or stacked
            padding: `${INSET}px ${INSET}px ${INSET}px ${theme.sizing.scale600}`,
            backgroundColor: theme.colors.inputFill, border: `${BORDER}px solid ${outlineColor(theme.colors)}`,
            ...corners(BOX_RADIUS),
            ":focus-within": { borderColor: theme.colors.borderSelected, boxShadow: `inset 0 0 0 1px ${theme.colors.borderSelected}` },
          })}
        >
          <textarea
            ref={input}
            data-stacked={stacked || undefined}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
            aria-label="Uw vraag over de WOR"
            placeholder={PLACEHOLDER}
            maxLength={MAX_QUESTION}
            rows={1}
            aria-describedby={AI_NOTICE_ID}
            className={css({
              // Beside the button it takes the width that is left; stacked it keeps the height set above
              // (flex: 1 in a column would squeeze it to one line).
              flex: stacked ? "none" : 1, minWidth: 0, resize: "none", border: 0, outline: "none", background: "transparent",
              overscrollBehavior: "contain", // scrolling to the end of the question does not scroll the page

              // Beside the button: one line centred on it. Stacked: the same space above, none below, and
              // the box's 16px text inset on the right too (4px box padding + 12px).
              padding: 0, paddingRight: stacked ? `${16 - INSET}px` : 0,
              margin: textMargin(SEND, stacked),
              [PHONE]: { margin: textMargin(SEND_PHONE, stacked) },
              fontFamily: theme.typography.ParagraphMedium.fontFamily, fontSize: "16px", lineHeight: `${LINE}px`,
              color: theme.colors.contentPrimary, overflowY: "auto",
              "::placeholder": { color: theme.colors.contentTertiary, opacity: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
            })}
          />
          <Button
            type="submit" size={SIZE.compact} isLoading={busy} disabled={tooShort}
            aria-label="Vraag stellen"
            onClick={(e) => e.stopPropagation()}
            overrides={{ BaseButton: { style: { width: `${SEND}px`, height: `${SEND}px`, flexShrink: 0, paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0, ...corners(SEND_RADIUS),
              ...(stacked ? { alignSelf: "flex-end" } : {}),
              [PHONE]: { width: `${SEND_PHONE}px`, height: `${SEND_PHONE}px` } } } }}
          >
            <ArrowUpIcon size={20} />
          </Button>
        </div>
        {near && (
          <p aria-live="polite" className={css({ ...theme.typography.ParagraphXSmall, color: theme.colors.contentSecondary, margin: `${theme.sizing.scale200} 0 0`, textAlign: "right" })}>
            {question.length} / {MAX_QUESTION} tekens
          </p>
        )}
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

/** Space around the text: centred on a one-line send button beside it, or (stacked) only above. */
function textMargin(button: number, stacked: boolean): string {
  const space = (button - LINE) / 2;
  return stacked ? `${space}px 0 0` : `${space}px 0`;
}

/** Arrow up, for sending. Lines after Feather's "arrow-up" icon (MIT). */
function ArrowUpIcon({ size }: Pick<IconProps, "size">) {
  return (
    <Icon viewBox="0 0 24 24" size={size}>
      <path fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" d="M12 19V5M5 12l7-7 7 7" />
    </Icon>
  );
}
