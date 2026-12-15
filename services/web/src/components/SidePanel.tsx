import { useEffect, useId, useState, type ReactNode } from "react";
import { useStyletron } from "baseui";
import { Drawer, ANCHOR, SIZE as DRAWER_SIZE } from "baseui/drawer";
import type { Conversation } from "../lib/types";
import { NARROW, useMedia } from "../lib/useMedia";
import { APP_HEIGHT } from "../lib/useVisibleHeight";
import { corners, glass, MOTION, NO_MOTION, outlineColor, RADIUS as RADII } from "../theme";
import { ConversationList } from "./ConversationList";
import { ICON, IconButton, MenuIcon, useIconButtonSize, WriteIcon } from "./IconButton";

const STATE_KEY = "wor-chat:side-panel"; // "open" | "closed", wide screens only
const GAP = 8; // around the card, inside the card, and between the buttons
const RADIUS = RADII.card; // 16px
// Sizes that follow the icon buttons (40px; 44px on phones).
const cardWidth = (button: number) => `${GAP + button + GAP}px`; // 56px; 60px on phones
/** Between ☰ and the pencil: 8px, 16px on phones so a thumb does not hit the wrong one. */
const betweenButtons = (narrow: boolean) => (narrow ? 16 : GAP);
const cardHeight = (button: number, between: number) => `${GAP + button + between + button + GAP}px`; // 104px; 120px on phones
const PANEL_WIDE = "min(400px, 40vw)";
const textInset = (button: number) => `${GAP + (button - ICON) / 2}px`; // 18px (20px on phones): text lines up with the icons above

/** Left padding the page's header needs while the closed card floats over its top left corner. */
export function floatingClearance(button: number): string {
  return `${GAP + GAP + button + GAP + 16}px`; // 80px; 84px on phones
}

/** Height the page's header needs while the closed card floats over it, so the content below starts
 * under the card: the card plus 8px above and below. 120px; 136px on phones. */
export function floatingHeaderHeight(button: number, narrow: boolean): string {
  return `${GAP + GAP + button + betweenButtons(narrow) + button + GAP + GAP}px`;
}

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
 * - Always fixed to the window's top left corner (8px in; top right on phones, clear of where lines start): it never
 *   scrolls away with the page.
 * - Closed: a small floating card (16px squircle corners, shadow) 8px from the top left of the page, holding two
 *   40×40px buttons (44×44px on phones): ☰ "Menu uitklappen" and a pencil "Nieuw gesprek". It takes no room, so the
 *   conversation stays centred on the whole page.
 * - Open on a wide screen: the card grows (400ms) into a grey aside beside the page, at most 400px wide,
 *   8px from the edges, 16px squircle corners, no shadow. ☰ stays put; the pencil becomes "Nieuw gesprek"; the
 *   conversation list and footer fade in. Whether it was open is remembered.
 * - Open on a phone: the card grows to fill the whole screen; ☰ morphs into × "Menu sluiten"; closes once a
 *   conversation is chosen.
 */
export function SidePanel({ conversations, currentId, onSelect, onNew, onRename, onDelete, footer, profile, alert, onDockedChange }: SidePanelProps) {
  const [css, theme] = useStyletron();
  const narrow = useMedia(NARROW);
  const button = useIconButtonSize();
  const CARD_WIDTH = cardWidth(button);
  const BETWEEN = betweenButtons(narrow);
  const CARD_HEIGHT = cardHeight(button, BETWEEN);
  const TEXT_INSET = textInset(button);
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
  // ☰ turns into × in the full-screen panel: one frame after it opens, so the turn is seen; back on close.
  const [crossed, setCrossed] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setCrossed(narrow && phoneOpen));
    return () => cancelAnimationFrame(frame);
  }, [narrow, phoneOpen]);

  // Closed, the card floats over the page in the same frosted glass as the question box's strip, with
  // a shadow and the same 1px outline as the question box (an inner shadow, so nothing moves). Open, it
  // is part of the page: grey, flat.
  const floating = { ...glass(theme.colors.backgroundPrimary), boxShadow: `inset 0 0 0 1px ${outlineColor(theme.colors)}, ${theme.lighting.shadow600}` };
  const embedded = { backgroundColor: theme.colors.backgroundSecondary, backdropFilter: "none", WebkitBackdropFilter: "none", boxShadow: "none" };
  const cardMotion = { transitionProperty: "width, height, border-radius, background-color, box-shadow", ...MOTION, ...NO_MOTION };

  /** Buttons, list and footer: collapsed (only the buttons show) or expanded at `width`. */
  const inner = (expanded: boolean, width: string, id: string, fullScreen = false) => (
    <div className={css({ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 })}>
      <div className={css({
        display: "flex", flexDirection: "column", gap: `${BETWEEN}px`, flexShrink: 0, padding: `${GAP}px`,
        alignItems: narrow ? "flex-end" : "flex-start", // phones: the card is top right, so ☰ / × is too
      })}>
        <IconButton label={fullScreen ? "Menu sluiten" : expanded ? "Menu inklappen" : alert ? `Menu uitklappen. ${alert}` : "Menu uitklappen"}
                    onClick={() => setOpen(!expanded)} dot={!expanded && !!alert} expanded={expanded}
                    controls={narrow ? `${panelId}-phone` : id}>
          <MenuIcon size={ICON} open={fullScreen && crossed} />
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
          position: "fixed", top: `${GAP}px`, zIndex: 10, overflow: "hidden",
          ...(narrow ? { right: `${GAP}px`, left: "auto" } : { left: `${GAP}px` }), // phones: top right, clear of where lines start
          width: docked ? PANEL_WIDE : CARD_WIDTH, height: docked ? `calc(var(${APP_HEIGHT}, 100dvh) - ${2 * GAP}px)` : CARD_HEIGHT,
          ...corners(RADIUS),
          ...(docked ? embedded : floating), ...cardMotion,
        })}>
          {inner(docked, PANEL_WIDE, panelId)}
        </aside>
      </div>
      {narrow && (
        // A full-screen takeover on a phone. The Drawer starts exactly as the closed card, on top of it,
        // and grows to fill the screen (and back), so ☰ stays put. Gives focus lock and Escape.
        <Drawer isOpen={phoneOpen} onClose={() => setPhoneOpen(false)} anchor={ANCHOR.right} size={DRAWER_SIZE.auto}
                autoFocus showBackdrop={false}
                overrides={{
                  Root: { style: { zIndex: 15 } }, // above the closed card (10), below menus and tooltips (20)
                  Close: { style: { display: "none" } }, // ☰ closes it, as does Escape
                  DrawerContainer: {
                    props: { role: "dialog", "aria-modal": true, "aria-label": "Gesprekken" },
                    style: ({ $isVisible }: { $isVisible: boolean }) => ({
                      transform: "none", opacity: 1, overflow: "hidden", boxSizing: "border-box",
                      top: $isVisible ? 0 : `${GAP}px`, right: $isVisible ? 0 : `${GAP}px`, left: "auto",
                      width: $isVisible ? "100vw" : CARD_WIDTH, height: $isVisible ? `var(${APP_HEIGHT}, 100dvh)` : CARD_HEIGHT,
                      ...corners($isVisible ? 0 : RADIUS),
                      // the card's own 8px offset moves inside, so the buttons stay where they were; 8px on the left too, so the lines are even
                      paddingTop: $isVisible ? `${GAP}px` : 0, paddingRight: $isVisible ? `${GAP}px` : 0, paddingLeft: $isVisible ? `${GAP}px` : 0,
                      ...($isVisible ? embedded : floating),
                      transitionProperty: "top, right, width, height, padding, border-radius, background-color, box-shadow",
                      ...MOTION, ...NO_MOTION,
                    }),
                  },
                  DrawerBody: { style: { marginTop: 0, marginRight: 0, marginBottom: 0, marginLeft: 0, height: "100%" } },
                }}>
          {inner(true, `calc(100vw - ${2 * GAP}px)`, `${panelId}-phone`, true)}
        </Drawer>
      )}
    </>
  );
}
