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
import { PLEX_MONO } from "./theme";
import { HeadingSmall, HeadingXSmall, LabelMedium, LabelSmall, ParagraphMedium, ParagraphSmall } from "baseui/typography";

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
interface Response {
  answer?: string; grounded?: boolean; sources?: Source[]; disclaimer?: string; model?: string; search_question?: string;
  error?: { code: string; message: string }; status: number; retryAfter?: string | null; seconds?: string;
}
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
              current.turns.map((t) => <TurnView key={t.id} turn={t} />)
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
          </div>
        </form>
      </main>
    </div>
  );
}

function TurnView({ turn }: { turn: Turn }) {
  const [css, theme] = useStyletron();
  const r = turn.response;
  const section = css({ marginBottom: theme.sizing.scale1000 });
  return (
    <section className={section}>
      <LabelMedium marginBottom="scale200" overrides={{ Block: { style: { fontWeight: 600, fontSize: "18px" } } }}>{turn.question}</LabelMedium>
      {r?.search_question && r.search_question !== turn.question && (
        <ParagraphSmall margin="0" color={theme.colors.contentTertiary}>Begrepen als: {r.search_question}</ParagraphSmall>
      )}
      {!r ? (
        <ParagraphSmall color={theme.colors.contentTertiary}>Bezig met zoeken en antwoorden…</ParagraphSmall>
      ) : r.error ? (
        <Banner kind={BANNER_KIND.negative} hierarchy={HIERARCHY.low}>
          {r.error.message}{r.retryAfter ? ` (opnieuw over ${r.retryAfter} s)` : ""}
        </Banner>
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
