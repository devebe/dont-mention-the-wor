import { useStyletron } from "baseui";
import { LabelSmall, ParagraphSmall } from "baseui/typography";
import type { Conversation } from "../lib/types";
import { ConversationItem } from "./ConversationItem";

interface Props {
  conversations: Conversation[]; // newest first
  currentId: string | null;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}

/** The saved conversations, newest first; each can be opened, renamed or deleted. */
export function ConversationList({ conversations, currentId, onSelect, onRename, onDelete }: Props) {
  const [css, theme] = useStyletron();
  const saved = conversations.filter((c) => c.turns.length > 0);
  return (
    <nav aria-label="Gesprekken" className={css({ padding: `0 8px ${theme.sizing.scale600}` })}>
      <LabelSmall as="h2" color={theme.colors.contentTertiary} marginTop="scale300" marginBottom="scale300" paddingLeft="10px">GESPREKKEN</LabelSmall>
      {saved.length === 0 && <ParagraphSmall color={theme.colors.contentTertiary} paddingLeft="10px">Nog geen gesprekken.</ParagraphSmall>}
      <ul className={css({ listStyle: "none", margin: 0, padding: 0 })}>
        {saved.map((c) => (
          <ConversationItem key={c.id} conversation={c} active={c.id === currentId}
                            onSelect={() => onSelect(c.id)} onRename={(t) => onRename(c.id, t)} onDelete={() => onDelete(c.id)} />
        ))}
      </ul>
      <ParagraphSmall color={theme.colors.contentTertiary} paddingLeft="10px" paddingRight="10px">
        Gesprekken blijven alleen in deze browser. Bij elke vraag gaan de laatste 3 beurten mee, zodat vervolgvragen werken.
      </ParagraphSmall>
    </nav>
  );
}
