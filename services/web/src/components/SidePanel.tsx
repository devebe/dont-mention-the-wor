import { useId, useState, type ReactNode } from "react";
import { useStyletron } from "baseui";
import { Drawer, ANCHOR, SIZE as DRAWER_SIZE } from "baseui/drawer";
import { Menu } from "baseui/icon";
import { PLACEMENT } from "baseui/tooltip";
import type { Conversation } from "../lib/types";
import { NARROW, useMedia } from "../lib/useMedia";
import { ConversationList } from "./ConversationList";
import { IconButton, WriteIcon } from "./IconButton";

const STATE_KEY = "wor-chat:side-panel"; // "open" | "closed", wide screens only
const RAIL = "56px";
const PANEL = "min(400px, 40vw)";

export interface SidePanelProps {
  conversations: Conversation[]; // newest first
  currentId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  /** Shown at the bottom of the expanded panel (the usage meter). */
  footer?: ReactNode;
  /** Something the visitor should see while the panel is collapsed (questions running low): adds a
   * warning dot to ☰ and this text to its tooltip and accessible name. */
  alert?: string | null;
}

function savedOpen(): boolean {
  try { return localStorage.getItem(STATE_KEY) === "open"; } catch { return false; }
}

/**
 * The side panel with the saved conversations. Collapsed, it is a narrow strip with two icon buttons:
 * "Menu uitklappen" (☰) and "Nieuw gesprek" (pencil). Expanded, it shows the conversation list and the
 * footer, at most 400px wide. On a wide screen it sits beside the page and remembers whether it was
 * open; on a phone it opens over the page and closes again once a conversation is chosen.
 */
export function SidePanel({ conversations, currentId, onSelect, onNew, onRename, onDelete, footer, alert }: SidePanelProps) {
  const [css, theme] = useStyletron();
  const narrow = useMedia(NARROW);
  const panelId = useId();
  const [wideOpen, setWideOpen] = useState(savedOpen);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const open = narrow ? overlayOpen : wideOpen;

  function setOpen(value: boolean) {
    if (narrow) { setOverlayOpen(value); return; }
    setWideOpen(value);
    try { localStorage.setItem(STATE_KEY, value ? "open" : "closed"); } catch { /* storage full: not remembered */ }
  }
  const closeOnPhone = () => { if (narrow) setOverlayOpen(false); };

  const toolbar = (expanded: boolean) => (
    <div className={css({
      display: "flex", flexDirection: expanded ? "row" : "column", alignItems: "center",
      justifyContent: expanded ? "space-between" : "flex-start", gap: theme.sizing.scale300,
      padding: theme.sizing.scale300, flexShrink: 0,
    })}>
      <IconButton label={expanded ? "Menu inklappen" : alert ? `Menu uitklappen. ${alert}` : "Menu uitklappen"}
                  onClick={() => setOpen(!expanded)} dot={!expanded && !!alert} expanded={expanded} controls={panelId} placement={expanded ? PLACEMENT.bottom : PLACEMENT.right}>
        <Menu size={24} />
      </IconButton>
      <IconButton label="Nieuw gesprek" onClick={() => { onNew(); closeOnPhone(); }}
                  placement={expanded ? PLACEMENT.bottom : PLACEMENT.right}>
        <WriteIcon size={20} />
      </IconButton>
    </div>
  );

  const content = (
    <div id={panelId} className={css({ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 })}>
      {toolbar(true)}
      <div className={css({ flex: 1, minHeight: 0, overflowY: "auto" })}>
        <ConversationList conversations={conversations} currentId={currentId}
                          onSelect={(id) => { onSelect(id); closeOnPhone(); }} onRename={onRename} onDelete={onDelete} />
      </div>
      {footer && (
        <div className={css({
          flexShrink: 0, padding: `${theme.sizing.scale400} ${theme.sizing.scale600} ${theme.sizing.scale500}`,
          borderTop: `1px solid ${theme.colors.borderOpaque}`,
        })}>
          {footer}
        </div>
      )}
    </div>
  );

  const reduceMotion = { "@media (prefers-reduced-motion: reduce)": { transition: "none" } };
  return (
    <>
      <aside aria-label="Zijpaneel" className={css({
        width: !narrow && open ? PANEL : RAIL, flexShrink: 0, height: "100%", overflow: "hidden",
        borderRight: `1px solid ${theme.colors.borderOpaque}`, backgroundColor: theme.colors.backgroundPrimary,
        transition: "width 200ms ease", ...reduceMotion,
      })}>
        {!narrow && open ? content : toolbar(false)}
      </aside>
      {narrow && (
        <Drawer isOpen={overlayOpen} onClose={() => setOverlayOpen(false)} anchor={ANCHOR.left} size={DRAWER_SIZE.auto}
                autoFocus showBackdrop
                overrides={{
                  Close: { style: { display: "none" } }, // the ☰ button closes it
                  DrawerContainer: { props: { role: "dialog", "aria-modal": true, "aria-label": "Gesprekken" }, style: { width: "min(400px, 85vw)" } },
                  DrawerBody: { style: { marginTop: 0, marginRight: 0, marginBottom: 0, marginLeft: 0, height: "100%" } },
                }}>
          {content}
        </Drawer>
      )}
    </>
  );
}
