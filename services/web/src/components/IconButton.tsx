import type { ReactNode } from "react";
import { useStyletron } from "baseui";
import { Icon, type IconProps } from "baseui/icon";
import { Button, KIND, SIZE } from "baseui/button";
import { StatefulTooltip, PLACEMENT } from "baseui/tooltip";
import { NARROW, useMedia } from "../lib/useMedia";
import { corners, MOTION, NO_MOTION, RADIUS } from "../theme";

type Placement = (typeof PLACEMENT)[keyof typeof PLACEMENT];

/** Side panel buttons: 40×40px (44×44px on phones, the touch target size), 8px squircle corners, a
 * 20px icon centred. */
export const ICON_BUTTON = 40;
/** The smallest touch target on phones (Apple's guideline; WCAG 2.5.5). */
export const TOUCH = 44;
export const ICON = 20;

/** The icon button size for this screen: TOUCH on phones, ICON_BUTTON elsewhere. */
export function useIconButtonSize(): number {
  return useMedia(NARROW) ? TOUCH : ICON_BUTTON;
}

interface Props {
  /** Read out by screen readers; shown as the tooltip, or next to the icon when `showLabel`. */
  label: string;
  onClick: () => void;
  /** The icon, drawn at 20px. */
  children: ReactNode;
  /** Show the label as text next to the icon; the button then fills the width it is given. */
  showLabel?: boolean;
  placement?: Placement;
  expanded?: boolean;
  controls?: string;
  /** Shows a small warning dot in the top right corner. */
  dot?: boolean;
}

/**
 * A square icon button (40×40px, 44×44px on phones, 8px squircle corners, 20px icon) whose name appears as a tooltip on hover and
 * keyboard focus (not on phones, below 768px: no hover there; screen readers still hear the name). With `showLabel` it grows into a text button; the icon stays exactly where it was.
 */
export function IconButton({ label, onClick, children, showLabel = false, placement = PLACEMENT.right, expanded, controls, dot }: Props) {
  const [css, theme] = useStyletron();
  const narrow = useMedia(NARROW);
  const size = narrow ? TOUCH : ICON_BUTTON;
  const inset = `${(size - ICON) / 2}px`; // 10px (12px on phones) on each side centres the 20px icon
  return (
    <StatefulTooltip content={label} placement={placement} showArrow accessibilityType="tooltip" onMouseEnterDelay={300}
                     // never when the text already says it, nor on phones: a tap would leave it hanging over the page
                     stateReducer={(_type, next) => (showLabel || narrow ? { ...next, isOpen: false } : next)}
                     overrides={{ Body: { style: { zIndex: 20 } } }}>
      <Button kind={KIND.tertiary} size={SIZE.compact} onClick={onClick}
              aria-label={label} aria-expanded={expanded} aria-controls={controls}
              overrides={{ BaseButton: { style: {
                position: "relative", justifyContent: "flex-start", overflow: "hidden", whiteSpace: "nowrap",
                width: showLabel ? "100%" : `${size}px`, minWidth: `${size}px`, height: `${size}px`,
                paddingTop: 0, paddingBottom: 0, paddingLeft: inset, paddingRight: inset,
                ...corners(RADIUS.control),
                ":hover": { backgroundColor: theme.colors.backgroundTertiary }, // also visible on the grey panel
                transitionProperty: "background-color, width", ...MOTION, ...NO_MOTION,
              } } }}>
        <span className={css({ display: "flex", flexShrink: 0, width: `${ICON}px`, height: `${ICON}px`, alignItems: "center", justifyContent: "center" })}>
          {children}
        </span>
        <span aria-hidden="true" className={css({
          ...theme.typography.LabelMedium, marginLeft: theme.sizing.scale400, // 12px after the icon
          opacity: showLabel ? 1 : 0, transitionProperty: "opacity", ...MOTION, ...NO_MOTION,
        })}>
          {label}
        </span>
        {dot && (
          <span aria-hidden="true" data-testid="warning-dot" className={css({
            position: "absolute", top: "6px", right: "6px", width: "8px", height: "8px", borderRadius: "50%",
            backgroundColor: theme.colors.contentWarning, boxShadow: `0 0 0 2px ${theme.colors.backgroundPrimary}`,
          })} />
        )}
      </Button>
    </StatefulTooltip>
  );
}

/** "Write": a pencil on a square, for a new conversation. Lines after Feather's "edit" icon (MIT). */
export function WriteIcon({ size }: Pick<IconProps, "size">) {
  return (
    <Icon viewBox="0 0 24 24" size={size}>
      <path fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
            d="M11 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7" />
      <path fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
            d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </Icon>
  );
}

/**
 * ☰ that morphs into × (`open`): the top and bottom lines turn 45° about their centres and meet in the
 * middle, the middle line fades. 400ms, none for visitors who ask for less motion. Lines after
 * Feather's "menu" icon (MIT).
 */
export function MenuIcon({ size, open = false }: Pick<IconProps, "size"> & { open?: boolean }) {
  const [css] = useStyletron();
  const line = (origin: string, transform: string, opacity = 1) => css({
    transformBox: "view-box", transformOrigin: origin, transform, opacity,
    transitionProperty: "transform, opacity", ...MOTION, ...NO_MOTION,
  });
  return (
    <Icon viewBox="0 0 24 24" size={size}>
      <g fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
        <line x1="4" y1="6" x2="20" y2="6" className={line("12px 6px", open ? "translateY(6px) rotate(45deg)" : "none")} />
        <line x1="4" y1="12" x2="20" y2="12" className={line("12px 12px", open ? "scaleX(0)" : "none", open ? 0 : 1)} />
        <line x1="4" y1="18" x2="20" y2="18" className={line("12px 18px", open ? "translateY(-6px) rotate(-45deg)" : "none")} />
      </g>
    </Icon>
  );
}
