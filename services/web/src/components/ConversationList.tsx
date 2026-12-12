import { useStyletron } from "baseui";
import { Button, KIND as BUTTON_KIND, SIZE } from "baseui/button";
import { LabelSmall, ParagraphSmall } from "baseui/typography";
import type { Conversation } from "../lib/types";

interface Props {
  conversations: Conversation[]; // newest first
  currentId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}

/** The saved conversations: start a new one, open one, delete one. */
export function ConversationList({ conversations, currentId, onSelect, onNew, onDelete }: Props) {
  const [css, theme] = useStyletron();
  const row = (active: boolean) => css({
    display: "flex", alignItems: "center", gap: theme.sizing.scale100, borderRadius: theme.borders.radius200,
    backgroundColor: active ? theme.colors.backgroundTertiary : "transparent",
  });
  const title = css({
    ...theme.typography.ParagraphSmall, flex: 1, minWidth: 0, textAlign: "left", border: 0, background: "none",
    color: theme.colors.contentPrimary, cursor: "pointer", padding: `${theme.sizing.scale300} ${theme.sizing.scale300}`,
    overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", borderRadius: theme.borders.radius200,
  });
  const saved = conversations.filter((c) => c.turns.length > 0);
  return (
    <nav aria-label="Gesprekken" className={css({ padding: theme.sizing.scale600 })}>
      <Button kind={BUTTON_KIND.secondary} size={SIZE.compact} onClick={onNew} overrides={{ BaseButton: { style: { width: "100%" } } }}>
        + Nieuw gesprek
      </Button>
      <LabelSmall as="h2" color={theme.colors.contentTertiary} marginTop="scale700" marginBottom="scale300">GESPREKKEN</LabelSmall>
      {saved.length === 0 && <ParagraphSmall color={theme.colors.contentTertiary}>Nog geen gesprekken.</ParagraphSmall>}
      <ul className={css({ listStyle: "none", margin: 0, padding: 0 })}>
        {saved.map((c) => (
          <li key={c.id} className={row(c.id === currentId)}>
            <button type="button" className={title} title={c.title} aria-current={c.id === currentId ? "page" : undefined} onClick={() => onSelect(c.id)}>
              {c.title}
            </button>
            <Button kind={BUTTON_KIND.tertiary} size={SIZE.mini} aria-label={`"${c.title}" verwijderen`}
                    onClick={() => { if (confirm(`Gesprek "${c.title}" verwijderen? Dit kan niet ongedaan worden gemaakt.`)) onDelete(c.id); }}>
              ✕
            </Button>
          </li>
        ))}
      </ul>
      <ParagraphSmall color={theme.colors.contentTertiary}>
        Gesprekken blijven alleen in deze browser. Bij elke vraag gaan de laatste 3 beurten mee, zodat vervolgvragen werken.
      </ParagraphSmall>
    </nav>
  );
}
