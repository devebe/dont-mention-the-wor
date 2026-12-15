import { useCallback, useEffect, useMemo, useState } from "react";
import { useStyletron } from "baseui";
import { Notification, KIND as NOTE_KIND } from "baseui/notification";
import { askChat, fetchLimits } from "../lib/chatClient";
import { APP_HEIGHT, useVisibleHeight } from "../lib/useVisibleHeight";
import { loadConversations, newestFirst, saveConversations, titleAfterAnswer, titleFor } from "../lib/conversationStore";
import type { Conversation, Limits, Turn } from "../lib/types";
import type { ThemePreference } from "../theme";
import { ProfileMenu } from "./ProfileMenu";
import { QuestionForm } from "./QuestionForm";
import { useIconButtonSize } from "./IconButton";
import { floatingClearance, floatingHeaderHeight, SidePanel } from "./SidePanel";
import { NARROW, useMedia } from "../lib/useMedia";
import { SiteHeader } from "./SiteHeader";
import { Thread } from "./Thread";
import { UsageMeter, usageAlert } from "./UsageMeter";

const newId = (prefix: string) => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** The page: the side panel with conversations on the left, the open conversation on the right. */
export function AppShell({ themePreference, onThemeChange }: { themePreference: ThemePreference; onThemeChange: (value: ThemePreference) => void }) {
  const [css, theme] = useStyletron();
  useVisibleHeight();
  const iconButton = useIconButtonSize();
  const narrow = useMedia(NARROW);
  const [conversations, setConversations] = useState<Conversation[]>(loadConversations);
  const [currentId, setCurrentId] = useState<string | null>(() => newestFirst(conversations)[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [limits, setLimits] = useState<Limits | null>(null);
  const [dropped, setDropped] = useState(0);
  const [docked, setDocked] = useState(false); // the side panel takes room beside the page

  useEffect(() => { void fetchLimits().then((l) => l && setLimits(l)); }, []);
  useEffect(() => {
    const n = saveConversations(newestFirst(conversations));
    if (n > 0) setDropped(n);
  }, [conversations]);

  const sorted = useMemo(() => newestFirst(conversations), [conversations]);
  const current = conversations.find((c) => c.id === currentId);
  const put = useCallback((c: Conversation) => setConversations((all) => [c, ...all.filter((x) => x.id !== c.id)]), []);

  function newConversation() {
    if (current && current.turns.length === 0) return; // reuse the empty one
    const empty = conversations.find((c) => c.turns.length === 0);
    if (empty) { setCurrentId(empty.id); return; }
    const conv: Conversation = { id: newId("c"), title: "Nieuw gesprek", turns: [] };
    put(conv);
    setCurrentId(conv.id);
  }

  function rename(id: string, title: string) {
    setConversations((all) => all.map((c) => (c.id === id ? { ...c, title } : c)));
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
    // Save into the conversation as it is now: the visitor may have renamed or deleted it while waiting.
    setConversations((all) => all.map((c) => (c.id !== conv.id ? c : {
      ...c,
      turns: c.turns.map((t) => (t.id === turn.id ? { ...t, response } : t)),
      title: titleAfterAnswer(c.title, conv.title, base.turns.length === 0, response.title),
    })));
    setBusy(false);
  }

  return (
    <div className={css({
      display: "flex", height: `var(${APP_HEIGHT}, 100dvh)`, // the visible part: stays above the keyboard
      backgroundColor: theme.colors.backgroundPrimary, color: theme.colors.contentPrimary,
    })}>
      <SidePanel conversations={sorted} currentId={currentId} onSelect={setCurrentId} onNew={newConversation}
                 onRename={rename} onDelete={remove} footer={limits && <UsageMeter limits={limits} />}
                 profile={<ProfileMenu themePreference={themePreference} onThemeChange={onThemeChange} />} alert={usageAlert(limits)} onDockedChange={setDocked} />
      <main className={css({ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, minWidth: 0 })}>
        {dropped > 0 && (
          <Notification kind={NOTE_KIND.warning} closeable onClose={() => setDropped(0)} overrides={{ Body: { style: { width: "auto", margin: theme.sizing.scale400 } } }}>
            De opslag van deze browser is vol: de {dropped} oudste gesprek(ken) zijn niet bewaard.
          </Notification>
        )}
        <Thread conversation={current} busy={busy} onAsk={(q) => void ask(q)}
                header={<SiteHeader inset={docked || narrow ? undefined : floatingClearance(iconButton)}
                                    insetRight={narrow ? floatingClearance(iconButton) : undefined}
                                    minHeight={docked ? undefined : floatingHeaderHeight(iconButton, narrow)}
                                    title={current && current.turns.length > 0 ? current.title : undefined} />}
                footer={<QuestionForm busy={busy} onAsk={(q) => void ask(q)} />} />
      </main>
    </div>
  );
}
