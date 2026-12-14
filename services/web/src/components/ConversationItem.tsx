import { useEffect, useRef, useState } from "react";
import { useStyletron } from "baseui";
import { Button, KIND, SIZE } from "baseui/button";
import { Overflow } from "baseui/icon";
import { StatefulMenu } from "baseui/menu";
import { Popover, PLACEMENT } from "baseui/popover";
import type { Conversation } from "../lib/types";
import { corners, RADIUS } from "../theme";
import { useIconButtonSize } from "./IconButton";

interface Props {
  conversation: Conversation;
  active: boolean;
  onSelect: () => void;
  onRename: (title: string) => void;
  onDelete: () => void;
}

/** Row: as high as the side panel buttons (40px; 44px on phones); the "⋯" button inside is 4px from
 * the edges (32px; 36px on phones), so its 4px corners stay concentric with the row's 8px. */
const EDGE = 4;
const INSET = `${EDGE}px`;

const ACTIONS = [{ id: "rename", label: "Naam wijzigen" }, { id: "delete", label: "Verwijderen" }];

/**
 * One saved conversation: its title (cut off with "…" when too long, in full on hover), and on hover
 * or focus a "⋯" button with a menu to rename or delete it.
 */
export function ConversationItem({ conversation, active, onSelect, onRename, onDelete }: Props) {
  const [css, theme] = useStyletron();
  const ROW = useIconButtonSize();
  const MORE = ROW - 2 * EDGE;
  const { title } = conversation;
  const [hover, setHover] = useState(false);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const input = useRef<HTMLInputElement>(null);

  // Focus the name field after the menu has closed and handed focus back to its button.
  useEffect(() => {
    if (!editing) return;
    const t = setTimeout(() => { input.current?.focus(); input.current?.select(); }, 0);
    return () => clearTimeout(t);
  }, [editing]);

  function choose(id: string) {
    setMenu(false);
    if (id === "rename") { setDraft(title); setEditing(true); }
    if (id === "delete" && confirm(`Gesprek "${title}" verwijderen? Dit kan niet ongedaan worden gemaakt.`)) onDelete();
  }

  function finish(save: boolean) {
    const name = draft.trim();
    if (save && name && name !== title) onRename(name);
    setEditing(false);
  }

  const showMore = hover || menu;
  return (
    <li onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
        className={css({
          display: "flex", alignItems: "center", gap: INSET, height: `${ROW}px`, boxSizing: "border-box",
          ...corners(RADIUS.control), paddingRight: INSET,
          // On the grey panel: the open conversation is a white row, hover a darker grey.
          backgroundColor: active ? theme.colors.backgroundPrimary : hover || menu ? theme.colors.backgroundTertiary : "transparent",
        })}>
      {editing ? (
        <input ref={input} value={draft} aria-label="Nieuwe naam voor het gesprek" maxLength={120}
               onChange={(e) => setDraft(e.target.value)} onBlur={() => finish(true)}
               onKeyDown={(e) => { if (e.key === "Enter") finish(true); if (e.key === "Escape") finish(false); }}
               className={css({
                 ...theme.typography.ParagraphSmall, flex: 1, minWidth: 0, boxSizing: "border-box",
                 height: `${MORE}px`, marginLeft: INSET, paddingTop: 0, paddingBottom: 0, paddingLeft: "4px", paddingRight: "4px", ...corners(RADIUS.nested),
                 border: `2px solid ${theme.colors.borderSelected}`, backgroundColor: theme.colors.backgroundPrimary,
                 color: theme.colors.contentPrimary, outline: "none",
               })} />
      ) : (
        <button type="button" title={title} aria-current={active ? "page" : undefined} onClick={onSelect}
                className={css({
                  ...theme.typography.ParagraphSmall, flex: 1, minWidth: 0, textAlign: "left", border: 0,
                  background: "none", color: theme.colors.contentPrimary, cursor: "pointer",
                  height: `${ROW}px`, paddingTop: 0, paddingBottom: 0, paddingLeft: "10px", paddingRight: 0,
                  ...corners(RADIUS.control),
                  overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                })}>
          {title}
        </button>
      )}
      {!editing && (
        <Popover isOpen={menu} onClick={() => setMenu((m) => !m)} placement={PLACEMENT.bottomRight} onClickOutside={() => setMenu(false)} onEsc={() => setMenu(false)}
                 focusLock autoFocus returnFocus overrides={{ Body: { style: { zIndex: 20 } } }}
                 content={<StatefulMenu items={ACTIONS} onItemSelect={({ item }) => choose(item.id)}
                                        overrides={{ List: { style: { minWidth: "160px" } } }} />}>
          <Button kind={KIND.tertiary} size={SIZE.mini}
                  aria-label={`Opties voor "${title}"`} aria-haspopup="menu" aria-expanded={menu}
                  overrides={{ BaseButton: { style: {
                    flexShrink: 0, width: `${MORE}px`, height: `${MORE}px`, paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0,
                    ...corners(RADIUS.nested), // 4px inside the 8px row: concentric
                    opacity: showMore ? 1 : 0,
                    ":focus": { opacity: 1 },
                    "@media (hover: none)": { opacity: 1 }, // touch screens have no hover: always show it
                  } } }}>
            <Overflow size={20} />
          </Button>
        </Popover>
      )}
    </li>
  );
}
