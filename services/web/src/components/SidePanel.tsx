import { useEffect, useId, useState, type ReactNode } from "react";
import { useStyletron } from "baseui";
import { Drawer, ANCHOR, SIZE as DRAWER_SIZE } from "baseui/drawer";
import { Menu } from "baseui/icon";
import type { Conversation } from "../lib/types";
import { NARROW, useMedia } from "../lib/useMedia";
import { corners, isDark, MOTION, NO_MOTION, RADIUS as RADII } from "../theme";
import { ConversationList } from "./ConversationList";
import { ICON, ICON_BUTTON, IconButton, WriteIcon } from "./IconButton";

const STATE_KEY = "wor-chat:side-panel"; // "open" | "closed", wide screens only
const GAP = 8; // around the card, inside the card, and between the buttons
const RADIUS = RADII.card; // 16px
const CARD_WIDTH = `${GAP + ICON_BUTTON + GAP}px`; // 56px
const CARD_HEIGHT = `${GAP + ICON_BUTTON + GAP + ICON_BUTTON + GAP}px`; // 104px
const PANEL_WIDE = "min(400px, 40vw)";
const TEXT_INSET = `${GAP + (ICON_BUTTON - ICON) / 2}px`; // 18px: text lines up with the icons above

/** Left padding the page's header needs while the closed card floats over its top left corner. */
export const FLOATING_CLEARANCE = `${GAP + GAP + ICON_BUTTON + GAP + 16}px`; // 80px

export interface SidePanelProps {
  conversations: Conversation[]; // newest first
  currentId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  /** Shown at the bottom of the expanded panel (the usage meter). */
  footer?: ReactNode;
  /** The visitor's profile row (with Instellingen), at the very bottom of the expanded panel. */
  profile?: ReactNode;
  /** Something the visitor should see while the panel is collapsed (questions running low): adds a
   * warning dot to ☰ and this text to its tooltip and accessible name. */
  alert?: string | null;
  /** Told whether the panel takes room beside the page (open on a wide screen) or floats over it. */
  onDockedChange?: (docked: boolean) => void;
}

function savedOpen(): boolean {
  try { return localStorage.getItem(STATE_KEY) === "open"; } catch { return false; }
}

/**
 * The side panel with the saved conversations.
 * - Always fixed to the window's top left corner (8px in): it never scrolls away with the page.
 * - Closed: a small floating card (16px squircle corners, shadow) 8px from the top left of the page, holding two
 *   40×40px buttons: ☰ "Menu uitklappen" and a pencil "Nieuw gesprek". It takes no room, so the
 *   conversation stays centred on the whole page.
 * - Open on a wide screen: the card grows (400ms) into a grey aside beside the page, at most 400px wide,
 *   8px from the edges, 16px squircle corners, no shadow. ☰ stays put; the pencil becomes "Nieuw gesprek"; the
 *   conversation list and footer fade in. Whether it was open is remembered.
 * - Open on a phone: the card grows to fill the whole screen; closes once a conversation is chosen.
 */
export function SidePanel({ conversations, currentId, onSelect, onNew, onRename, onDelete, footer, profile, alert, onDockedChange }: SidePanelProps) {
  const [css, theme] = useStyletron();
  const narrow = useMedia(NARROW);
  const panelId = useId();
  const [wideOpen, setWideOpen] = useState(savedOpen);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const docked = !narrow && wideOpen;
  useEffect(() => { onDockedChange?.(docked); }, [docked, onDockedChange]);

  function setOpen(value: boolean) {
    if (narrow) { setPhoneOpen(value); return; }
    setWideOpen(value);
    try { localStorage.setItem(STATE_KEY, value ? "open" : "closed"); } catch { /* storage full: not remembered */ }
  }
  const closeOnPhone = () => { if (narrow) setPhoneOpen(false); };

  // Closed, the card lifts off the page: white with a shadow (dark mode: a lighter grey, as a shadow
  // hardly shows there). Open, it is part of the page: grey, flat.
  const floating = { backgroundColor: isDark(theme) ? theme.colors.backgroundSecondary : theme.colors.backgroundPrimary, boxShadow: theme.lighting.shadow600 };
  const embedded = { backgroundColor: theme.colors.backgroundSecondary, boxShadow: "none" };
  const cardMotion = { transitionProperty: "width, height, border-radius, background-color, box-shadow", ...MOTION, ...NO_MOTION };

  /** Buttons, list and footer: collapsed (only the buttons show) or expanded at `width`. */
  const inner = (expanded: boolean, width: string, id: string) => (
    <div className={css({ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 })}>
      <div className={css({ display: "flex", flexDirection: "column", gap: `${GAP}px`, flexShrink: 0, padding: `${GAP}px` })}>
        <IconButton label={expanded ? "Menu inklappen" : alert ? `Menu uitklappen. ${alert}` : "Menu uitklappen"}
                    onClick={() => setOpen(!expanded)} dot={!expanded && !!alert} expanded={expanded}
                    controls={narrow ? `${panelId}-phone` : id}>
          <Menu size={ICON} />
        </IconButton>
        <IconButton label="Nieuw gesprek" showLabel={expanded} onClick={() => { onNew(); closeOnPhone(); }}>
          <WriteIcon size={ICON} />
        </IconButton>
      </div>
      {/* Kept at the expanded width, so nothing re-wraps while the card grows; unreachable when collapsed. */}
      <div id={id} inert={!expanded} aria-hidden={!expanded} className={css({
        display: "flex", flexDirection: "column", flex: 1, minHeight: 0, width,
        opacity: expanded ? 1 : 0, transitionProperty: "opacity", ...MOTION, ...NO_MOTION,
      })}>
        <div className={css({ flex: 1, minHeight: 0, overflowY: "auto", paddingTop: theme.sizing.scale400 })}>
          <ConversationList conversations={conversations} currentId={currentId}
                            onSelect={(cid) => { onSelect(cid); closeOnPhone(); }} onRename={onRename} onDelete={onDelete} />
        </div>
        {footer && (
          <div className={css({
            flexShrink: 0, paddingTop: theme.sizing.scale400, paddingBottom: theme.sizing.scale500,
            paddingLeft: TEXT_INSET, paddingRight: TEXT_INSET, borderTop: `1px solid ${theme.colors.backgroundTertiary}`,
          })}>
            {footer}
          </div>
        )}
        {profile && (
          // 8px around the row, like the buttons at the top, so its icon lines up with theirs.
          <div className={css({ flexShrink: 0, padding: `${GAP}px`, borderTop: `1px solid ${theme.colors.backgroundTertiary}` })}>
            {profile}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* The room the panel takes in the page: none while it floats, the card plus its margin when docked.
          The card itself is fixed to the window, so it never scrolls away, whatever the page does. */}
      <div className={css({
        position: "relative", flexShrink: 0, height: "100%",
        width: docked ? `calc(${PANEL_WIDE} + ${GAP}px)` : "0px", transitionProperty: "width", ...MOTION, ...NO_MOTION,
      })}>
        <aside aria-label="Zijpaneel" className={css({
          position: "fixed", top: `${GAP}px`, left: `${GAP}px`, zIndex: 10, overflow: "hidden",
          width: docked ? PANEL_WIDE : CARD_WIDTH, height: docked ? `calc(100dvh - ${2 * GAP}px)` : CARD_HEIGHT,
          ...corners(RADIUS),
          ...(docked ? embedded : floating), ...cardMotion,
        })}>
          {inner(docked, PANEL_WIDE, panelId)}
        </aside>
      </div>
      {narrow && (
        // A full-screen takeover on a phone. The Drawer starts exactly as the closed card, on top of it,
        // and grows to fill the screen (and back), so ☰ stays put. Gives focus lock and Escape.
        <Drawer isOpen={phoneOpen} onClose={() => setPhoneOpen(false)} anchor={ANCHOR.left} size={DRAWER_SIZE.auto}
                autoFocus showBackdrop={false}
                overrides={{
                  Root: { style: { zIndex: 15 } }, // above the closed card (10), below menus and tooltips (20)
                  Close: { style: { display: "none" } }, // ☰ closes it, as does Escape
                  DrawerContainer: {
                    props: { role: "dialog", "aria-modal": true, "aria-label": "Gesprekken" },
                    style: ({ $isVisible }: { $isVisible: boolean }) => ({
                      transform: "none", opacity: 1, overflow: "hidden", boxSizing: "border-box",
                      top: $isVisible ? 0 : `${GAP}px`, left: $isVisible ? 0 : `${GAP}px`,
                      width: $isVisible ? "100vw" : CARD_WIDTH, height: $isVisible ? "100dvh" : CARD_HEIGHT,
                      ...corners($isVisible ? 0 : RADIUS),
                      // the card's own 8px offset moves inside, so the buttons stay where they were
                      paddingTop: $isVisible ? `${GAP}px` : 0, paddingLeft: $isVisible ? `${GAP}px` : 0,
                      ...($isVisible ? embedded : floating),
                      transitionProperty: "top, left, width, height, padding, border-radius, background-color, box-shadow",
                      ...MOTION, ...NO_MOTION,
                    }),
                  },
                  DrawerBody: { style: { marginTop: 0, marginRight: 0, marginBottom: 0, marginLeft: 0, height: "100%" } },
                }}>
          {inner(true, `calc(100vw - ${2 * GAP}px)`, `${panelId}-phone`)}
        </Drawer>
      )}
    </>
  );
}
