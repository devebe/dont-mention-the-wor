import { useCallback, useEffect, useMemo, useState } from "react";
import { useStyletron } from "baseui";
import { Drawer, ANCHOR, SIZE as DRAWER_SIZE } from "baseui/drawer";
import { Notification, KIND as NOTE_KIND } from "baseui/notification";
import { askChat, fetchLimits } from "../lib/chatClient";
import { loadConversations, newestFirst, saveConversations, titleFor } from "../lib/conversationStore";
import type { Conversation, Limits, Turn } from "../lib/types";
import { ConversationList } from "./ConversationList";
import { QuestionForm } from "./QuestionForm";
import { SiteHeader } from "./SiteHeader";
import { Thread } from "./Thread";

const NARROW = "(max-width: 767px)";
const newId = (prefix: string) => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const on = () => setMatch(list.matches);
    list.addEventListener("change", on);
    return () => list.removeEventListener("change", on);
  }, [query]);
  return match;
}

/** The page: conversation list on the left (a drawer on phones), the open conversation on the right. */
export function AppShell({ dark, onDarkChange }: { dark: boolean; onDarkChange: (dark: boolean) => void }) {
  const [css, theme] = useStyletron();
  const narrow = useMedia(NARROW);
  const [conversations, setConversations] = useState<Conversation[]>(loadConversations);
  const [currentId, setCurrentId] = useState<string | null>(() => newestFirst(conversations)[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [limits, setLimits] = useState<Limits | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [dropped, setDropped] = useState(0);

  useEffect(() => { void fetchLimits().then((l) => l && setLimits(l)); }, []);
  useEffect(() => {
    const n = saveConversations(newestFirst(conversations));
    if (n > 0) setDropped(n);
  }, [conversations]);

  const sorted = useMemo(() => newestFirst(conversations), [conversations]);
  const current = conversations.find((c) => c.id === currentId);
  const put = useCallback((c: Conversation) => setConversations((all) => [c, ...all.filter((x) => x.id !== c.id)]), []);

  function newConversation() {
    setDrawer(false);
    if (current && current.turns.length === 0) return; // reuse the empty one
    const empty = conversations.find((c) => c.turns.length === 0);
    if (empty) { setCurrentId(empty.id); return; }
    const conv: Conversation = { id: newId("c"), title: "Nieuw gesprek", turns: [] };
    put(conv);
    setCurrentId(conv.id);
  }

  function remove(id: string) {
    const rest = conversations.filter((c) => c.id !== id);
    setConversations(rest);
    if (id === currentId) setCurrentId(newestFirst(rest)[0]?.id ?? null);
  }

  async function ask(question: string) {
    if (busy) return;
    const base: Conversation = current ?? { id: newId("c"), title: "Nieuw gesprek", turns: [] };
    const turn: Turn = { id: newId("t"), question, at: new Date().toISOString(), response: null };
    const conv: Conversation = {
      ...base,
      title: base.turns.length === 0 ? titleFor(question) : base.title,
      turns: [...base.turns, turn],
      updated: turn.at,
    };
    put(conv);
    setCurrentId(conv.id);
    setBusy(true);
    const response = await askChat(question, base.turns);
    if (response.limits) setLimits(response.limits);
    put({ ...conv, turns: conv.turns.map((t) => (t.id === turn.id ? { ...t, response } : t)) });
    setBusy(false);
  }

  const list = (
    <ConversationList
      conversations={sorted}
      currentId={currentId}
      onSelect={(id) => { setCurrentId(id); setDrawer(false); }}
      onNew={newConversation}
      onDelete={remove}
    />
  );

  return (
    <div className={css({
      display: "grid", gridTemplateColumns: narrow ? "1fr" : "300px 1fr", height: "100dvh",
      backgroundColor: theme.colors.backgroundPrimary, color: theme.colors.contentPrimary,
    })}>
      {narrow ? (
        <Drawer isOpen={drawer} onClose={() => setDrawer(false)} anchor={ANCHOR.left} size={DRAWER_SIZE.auto} autoFocus
                overrides={{ DrawerBody: { style: { marginLeft: 0, marginRight: 0, width: "min(320px, 85vw)" } } }}>
          {list}
        </Drawer>
      ) : (
        <aside className={css({ borderRight: `1px solid ${theme.colors.borderOpaque}`, overflowY: "auto" })}>{list}</aside>
      )}
      <main className={css({ display: "flex", flexDirection: "column", minHeight: 0, minWidth: 0 })}>
        <SiteHeader dark={dark} onDarkChange={onDarkChange} onOpenList={narrow ? () => setDrawer(true) : undefined} />
        {dropped > 0 && (
          <Notification kind={NOTE_KIND.warning} closeable onClose={() => setDropped(0)} overrides={{ Body: { style: { width: "auto", margin: theme.sizing.scale400 } } }}>
            De opslag van deze browser is vol: de {dropped} oudste gesprek(ken) zijn niet bewaard.
          </Notification>
        )}
        <Thread conversation={current} busy={busy} onAsk={(q) => void ask(q)} />
        <QuestionForm busy={busy} limits={limits} onAsk={(q) => void ask(q)} />
      </main>
    </div>
  );
}
