import type { ReactNode } from "react";
import { useStyletron } from "baseui";
import { Icon, type IconProps } from "baseui/icon";
import { Button, KIND, SIZE } from "baseui/button";
import { StatefulTooltip, PLACEMENT } from "baseui/tooltip";
import { corners, MOTION, NO_MOTION, RADIUS } from "../theme";

type Placement = (typeof PLACEMENT)[keyof typeof PLACEMENT];

/** Side panel buttons: 40×40px, 8px squircle corners, a 20px icon centred. */
export const ICON_BUTTON = 40;
export const ICON = 20;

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
 * A square icon button (40×40px, 8px squircle corners, 20px icon) whose name appears as a tooltip on hover and
 * keyboard focus. With `showLabel` it grows into a text button; the icon stays exactly where it was.
 */
export function IconButton({ label, onClick, children, showLabel = false, placement = PLACEMENT.right, expanded, controls, dot }: Props) {
  const [css, theme] = useStyletron();
  const inset = `${(ICON_BUTTON - ICON) / 2}px`; // 10px on each side centres the 20px icon
  return (
    <StatefulTooltip content={label} placement={placement} showArrow accessibilityType="tooltip" onMouseEnterDelay={300}
                     stateReducer={(_type, next) => (showLabel ? { ...next, isOpen: false } : next)} // the text already says it
                     overrides={{ Body: { style: { zIndex: 20 } } }}>
      <Button kind={KIND.tertiary} size={SIZE.compact} onClick={onClick}
              aria-label={label} aria-expanded={expanded} aria-controls={controls}
              overrides={{ BaseButton: { style: {
                position: "relative", justifyContent: "flex-start", overflow: "hidden", whiteSpace: "nowrap",
                width: showLabel ? "100%" : `${ICON_BUTTON}px`, minWidth: `${ICON_BUTTON}px`, height: `${ICON_BUTTON}px`,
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
