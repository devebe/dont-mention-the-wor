import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useStyletron } from "baseui";
import { Banner, KIND as BANNER_KIND, HIERARCHY } from "baseui/banner";
import { Button, KIND as BUTTON_KIND, SIZE } from "baseui/button";
import { FormControl } from "baseui/form-control";
import { StyledLink } from "baseui/link";
import { Navigation } from "baseui/side-navigation";
import { Switch } from "baseui/switch";
import { Tag, KIND as TAG_KIND } from "baseui/tag";
import { Textarea } from "baseui/textarea";
import { isDark, PLEX_MONO, QUESTION_BUBBLE } from "./theme";
import { HeadingSmall, HeadingXSmall, LabelSmall, ParagraphMedium, ParagraphSmall } from "baseui/typography";

// The deployed chat; override with VITE_CHAT_ENDPOINT (e.g. a local `npm run dev` of the chat Worker).
const ENDPOINT = import.meta.env.VITE_CHAT_ENDPOINT ?? "https://wor-llm-config.raadbijmedezeggenschap.workers.dev/api/chat";
const KEY = "wor-chat-test:conversations"; // shared with the other test pages on this origin
const EXAMPLES = [
  "Wanneer heeft de ondernemingsraad instemmingsrecht?",
  "Hoe vaak moet de ondernemer overleggen met de OR?",
  "Does the works council have a right to advise on a reorganisation?",
];
const KIND_LABEL: Record<string, string> = {
  Article: "wetsartikel", Paragraph: "wetsartikel (lid)", Item: "wetsartikel (onderdeel)", Term: "begrip",
  Chapter: "hoofdstuk", Ruling: "uitspraak", Conclusie: "conclusie A-G",
};

interface Source { ref: string; node_id: string; kind: string; citation: string; url: string | null; excerpt: string }
/** Today's usage, as the chat reports it (chat-api 0.3 `limits`). */
interface Limits {
  visitor: { used: number; limit: number };
  site: { used: number; limit: number };
  per_minute: number;
  resets_at: string;
}
interface Response {
  answer?: string; grounded?: boolean; sources?: Source[]; disclaimer?: string; model?: string; search_question?: string;
  truncated?: boolean; limits?: Limits;
  error?: { code: string; message: string }; status: number; retryAfter?: string | null; seconds?: string;
}
const LIMITS_ENDPOINT = ENDPOINT.replace(/\/api\/chat$/, "/api/limits");
interface Turn { id: string; question: string; at: string; response: Response | null }
interface Conversation { id: string; title: string; turns: Turn[] }

function load(): Conversation[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; }
}

export function App({ dark, onDarkChange }: { dark: boolean; onDarkChange: (dark: boolean) => void }) {
  const [css, theme] = useStyletron();
  const [conversations, setConversations] = useState<Conversation[]>(load);
  const [currentId, setCurrentId] = useState<string | null>(conversations[0]?.id ?? null);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [limits, setLimits] = useState<Limits | null>(null);

  // Show today's counts before the first question (does not count as one). An older chat without
  // /api/limits simply leaves the meter hidden.
  useEffect(() => {
    fetch(LIMITS_ENDPOINT)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data?.limits && setLimits(data.limits))
      .catch(() => {});
  }, []);
  const thread = useRef<HTMLDivElement>(null);

  useEffect(() => localStorage.setItem(KEY, JSON.stringify(conversations)), [conversations]);
  const current = conversations.find((c) => c.id === currentId);
  useEffect(() => { thread.current?.scrollTo({ top: thread.current.scrollHeight }); }, [current?.turns.length, busy]);

  function newConversation() {
    if (current && current.turns.length === 0) return;
    const conv: Conversation = { id: "c" + Date.now(), title: "Nieuw gesprek", turns: [] };
    setConversations((all) => [conv, ...all]);
    setCurrentId(conv.id);
  }

  function deleteCurrent() {
    if (!current || !confirm(`"${current.title}" verwijderen?`)) return;
    const rest = conversations.filter((c) => c.id !== current.id);
    setConversations(rest);
    setCurrentId(rest[0]?.id ?? null);
  }

  async function ask(text: string) {
    const q = text.trim();
    if (q.length < 3 || busy) return;
    let conv = current ?? { id: "c" + Date.now(), title: "Nieuw gesprek", turns: [] };
    // Last 3 answered turns, oldest first; a "not found" answer is sent empty.
    const history = conv.turns
      .filter((t) => t.response?.answer !== undefined)
      .slice(-3)
      .map((t) => ({ question: t.question, answer: t.response!.grounded ? t.response!.answer!.slice(0, 6000) : "" }));
    const turn: Turn = { id: "t" + Date.now(), question: q, at: new Date().toISOString(), response: null };
    conv = { ...conv, title: conv.turns.length === 0 ? (q.length > 60 ? q.slice(0, 57) + "…" : q) : conv.title, turns: [...conv.turns, turn] };
    const update = (c: Conversation) => setConversations((all) => [c, ...all.filter((x) => x.id !== c.id)]);
    update(conv);
    setCurrentId(conv.id);
    setQuestion("");
    setBusy(true);

    const started = performance.now();
    let response: Response;
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(history.length ? { question: q, history } : { question: q }),
      });
      response = { ...(await res.json()), status: res.status, retryAfter: res.headers.get("Retry-After"),
                   seconds: ((performance.now() - started) / 1000).toFixed(1) };
    } catch (err) {
      response = { error: { code: "network", message: `De chat is niet bereikbaar: ${(err as Error).message}` }, status: 0 };
    }
    if (response.limits) setLimits(response.limits);
    update({ ...conv, turns: conv.turns.map((t) => (t.id === turn.id ? { ...t, response } : t)) });
    setBusy(false);
  }

  const submit = (e: FormEvent) => { e.preventDefault(); void ask(question); };

  return (
    <div className={css({
      display: "grid", gridTemplateColumns: "300px 1fr", height: "100vh",
      backgroundColor: theme.colors.backgroundPrimary, color: theme.colors.contentPrimary,
    })}>
      <aside className={css({ borderRight: `1px solid ${theme.colors.borderOpaque}`, padding: theme.sizing.scale600, overflowY: "auto" })}>
        <Button kind={BUTTON_KIND.secondary} size={SIZE.compact} onClick={newConversation} overrides={{ BaseButton: { style: { width: "100%" } } }}>
          + Nieuw gesprek
        </Button>
        <LabelSmall color={theme.colors.contentTertiary} marginTop="scale700" marginBottom="scale300">GESPREKKEN</LabelSmall>
        <Navigation
          items={conversations.map((c) => ({ title: c.title, itemId: c.id }))}
          activeItemId={currentId ?? ""}
          onChange={({ event, item }) => { event.preventDefault(); setCurrentId(item.itemId ?? null); }}
        />
        {current && current.turns.length > 0 && (
          <Button kind={BUTTON_KIND.tertiary} size={SIZE.mini} onClick={deleteCurrent} overrides={{ BaseButton: { style: { marginTop: theme.sizing.scale600 } } }}>
            Dit gesprek verwijderen
          </Button>
        )}
        <ParagraphSmall color={theme.colors.contentTertiary}>
          Opgeslagen in deze browser. Bij elke vraag gaan de laatste 3 beurten mee, zodat vervolgvragen werken.
        </ParagraphSmall>
      </aside>

      <main className={css({ display: "flex", flexDirection: "column", minHeight: 0 })}>
        <header className={css({
          display: "flex", justifyContent: "space-between", alignItems: "center", gap: theme.sizing.scale600,
          padding: `${theme.sizing.scale500} ${theme.sizing.scale800}`, borderBottom: `1px solid ${theme.colors.borderOpaque}`,
        })}>
          <div>
            <HeadingSmall margin="0">WOR chat</HeadingSmall>
            <ParagraphSmall margin="0" color={theme.colors.contentTertiary}>Testpagina met Base Web (Uber), standaardthema. Geen officiële website.</ParagraphSmall>
          </div>
          <Switch checked={dark} onChange={(e) => onDarkChange(e.target.checked)}>Donker thema</Switch>
        </header>

        <div ref={thread} className={css({ flex: 1, overflowY: "auto", padding: `${theme.sizing.scale600} ${theme.sizing.scale800}` })}>
          <div className={css({ maxWidth: "760px", margin: "0 auto" })}>
            {!current || current.turns.length === 0 ? (
              <>
                <HeadingXSmall>Nieuw gesprek</HeadingXSmall>
                <ParagraphMedium>Probeer bijvoorbeeld:</ParagraphMedium>
                <div className={css({ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: theme.sizing.scale300 })}>
                  {EXAMPLES.map((q) => (
                    <Button key={q} kind={BUTTON_KIND.secondary} size={SIZE.compact} onClick={() => void ask(q)}>{q}</Button>
                  ))}
                </div>
              </>
            ) : (
              current.turns.map((t) => <TurnView key={t.id} turn={t} onRetry={busy ? undefined : () => void ask(t.question)} />)
            )}
          </div>
        </div>

        <form onSubmit={submit} className={css({ padding: `${theme.sizing.scale500} ${theme.sizing.scale800}`, borderTop: `1px solid ${theme.colors.borderOpaque}` })}>
          <div className={css({ maxWidth: "760px", margin: "0 auto" })}>
            <FormControl label="Uw vraag over de WOR" caption="Enter = versturen, Shift+Enter = nieuwe regel">
              <div className={css({ display: "flex", gap: theme.sizing.scale400, alignItems: "flex-end" })}>
                <Textarea
                  value={question}
                  onChange={(e) => setQuestion((e.target as HTMLTextAreaElement).value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(question); } }}
                  placeholder="Bijvoorbeeld: Wanneer heeft de ondernemingsraad instemmingsrecht?"
                  maxLength={1000}
                  rows={2}
                />
                <Button type="submit" isLoading={busy}>Vraag stellen</Button>
              </div>
            </FormControl>
            {limits && <UsageMeter limits={limits} />}
          </div>
        </form>
      </main>
    </div>
  );
}

function TurnView({ turn, onRetry }: { turn: Turn; onRetry?: () => void }) {
  const [css, theme] = useStyletron();
  const r = turn.response;
  const section = css({ marginBottom: theme.sizing.scale1000 });
  return (
    <section className={section}>
      {/* The question: a speech bubble on the right; the answer below stays full width on the left. */}
      <div className={css({ display: "flex", flexDirection: "column", alignItems: "flex-end", marginBottom: theme.sizing.scale500 })}>
        <h3 className={css({
          ...theme.typography.ParagraphMedium,
          margin: 0,
          padding: "8px 12px",
          borderRadius: "16px 16px 0 16px", // all corners round except bottom right: the bubble's tail
          backgroundColor: isDark(theme) ? QUESTION_BUBBLE.dark : QUESTION_BUBBLE.light,
          color: theme.colors.contentPrimary,
          maxWidth: "80%",
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
        })}>{turn.question}</h3>
        {r?.search_question && r.search_question !== turn.question && (
          <ParagraphSmall margin="4px 0 0" color={theme.colors.contentTertiary}>Begrepen als: {r.search_question}</ParagraphSmall>
        )}
      </div>
      {!r ? (
        <ParagraphSmall color={theme.colors.contentTertiary}>Bezig met zoeken en antwoorden…</ParagraphSmall>
      ) : r.error ? (
        <ErrorNotice response={r} onRetry={onRetry} />
      ) : (
        <>
          <Tag closeable={false} kind={r.grounded ? TAG_KIND.green : TAG_KIND.yellow}>
            {r.grounded ? "Uit de bronnen" : "Niet gevonden in de bronnen"}
          </Tag>
          <ParagraphMedium overrides={{ Block: { style: { whiteSpace: "pre-wrap" } } }}>{withRefs(r.answer ?? "", turn.id)}</ParagraphMedium>
          {!!r.sources?.length && (
            <>
              <HeadingXSmall marginBottom="scale300">Bronnen</HeadingXSmall>
              <ol className={css({ paddingLeft: theme.sizing.scale700, marginTop: 0 })}>
                {r.sources.map((s) => (
                  <li key={s.ref} id={`${turn.id}-${s.ref}`} className={css({ marginBottom: theme.sizing.scale400 })}>
                    <Citation>{s.url ? <StyledLink href={s.url} target="_blank" rel="noopener">{s.citation}</StyledLink> : s.citation}</Citation>
                    <Tag closeable={false} kind={TAG_KIND.gray} overrides={{ Root: { style: { marginTop: 0, marginBottom: 0 } } }}>
                      {KIND_LABEL[s.kind] ?? s.kind}
                    </Tag>
                    <ParagraphSmall margin="0" color={theme.colors.contentTertiary}>{s.excerpt}</ParagraphSmall>
                  </li>
                ))}
              </ol>
            </>
          )}
          <ParagraphSmall color={theme.colors.contentTertiary}>
            {r.model} · {r.seconds} s · {new Date(turn.at).toLocaleString("nl-NL")}
          </ParagraphSmall>
        </>
      )}
      {r?.disclaimer && <Banner kind={BANNER_KIND.warning} hierarchy={HIERARCHY.low}>{r.disclaimer}</Banner>}
    </section>
  );
}

/** Plain text with [S1] markers turned into links to the turn's source list (no HTML from the API). */
function withRefs(text: string, id: string): ReactNode[] {
  return text.split(/(\[S\d+\])/).map((part, i) => {
    const m = part.match(/^\[(S\d+)\]$/);
    return m ? (
      <sup key={i}><Citation><StyledLink href={`#${id}-${m[1]}`}>[{m[1].slice(1)}]</StyledLink></Citation></sup>
    ) : part;
  });
}

/** Citations (article numbers, ECLIs, [n] markers) in IBM Plex Mono. */
function Citation({ children }: { children: ReactNode }) {
  const [css] = useStyletron();
  return <span className={css({ fontFamily: PLEX_MONO, fontWeight: 500 })}>{children}</span>;
}

/** How many questions are left today, and the rules behind it (chat-api `limits`). */
function UsageMeter({ limits }: { limits: Limits }) {
  const [css, theme] = useStyletron();
  const left = Math.max(0, limits.visitor.limit - limits.visitor.used);
  const siteLeft = Math.max(0, limits.site.limit - limits.site.used);
  const low = left <= 3 || siteLeft <= 5;
  const resets = new Date(limits.resets_at).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
  return (
    <div className={css({ marginTop: theme.sizing.scale300 })}>
      <ParagraphSmall margin="0" color={low ? theme.colors.contentWarning : theme.colors.contentSecondary}>
        {left === 0
          ? `U heeft vandaag geen vragen meer over. Om ${resets} kunt u weer vragen stellen.`
          : `Nog ${left} van ${limits.visitor.limit} vragen vandaag.`}
        {siteLeft <= 10 && left > 0 ? ` De hele site heeft vandaag nog ${siteLeft} vragen.` : ""}
      </ParagraphSmall>
      <details className={css({ ...theme.typography.ParagraphXSmall, color: theme.colors.contentTertiary, marginTop: theme.sizing.scale100 })}>
        <summary className={css({ cursor: "pointer" })}>Hoeveel kan ik vragen?</summary>
        Maximaal {limits.per_minute} vragen per minuut en {limits.visitor.limit} per dag, en {limits.site.limit} per
        dag voor de hele site, zodat de gratis rekenruimte niet opraakt. Iedereen op hetzelfde netwerk (bijvoorbeeld
        op kantoor) deelt deze {limits.visitor.limit} vragen. De tellers beginnen om {resets} opnieuw. Vragen waar
        niets over gevonden wordt, tellen ook mee.
      </details>
    </div>
  );
}

/** A failed question: the message, a countdown when the chat says when to retry, and a retry button. */
function ErrorNotice({ response, onRetry }: { response: Response; onRetry?: () => void }) {
  const [css, theme] = useStyletron();
  const code = response.error?.code ?? "internal";
  const wait = code === "rate_limited" ? Number(response.retryAfter) || 60 : 0;
  const [left, setLeft] = useState(wait);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  const tomorrow = code === "daily_limit" || code === "capacity_reached";
  return (
    <Banner kind={BANNER_KIND.negative} hierarchy={HIERARCHY.low}>
      {response.error?.message}
      {left > 0 && ` Nog ${left} s.`}
      {!tomorrow && onRetry && (
        <div className={css({ marginTop: theme.sizing.scale300 })}>
          <Button size={SIZE.mini} kind={BUTTON_KIND.secondary} disabled={left > 0} onClick={onRetry}>Opnieuw proberen</Button>
        </div>
      )}
    </Banner>
  );
}
