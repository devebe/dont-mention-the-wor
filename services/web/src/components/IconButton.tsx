import type { ReactNode } from "react";
import { useStyletron } from "baseui";
import { Icon, type IconProps } from "baseui/icon";
import { Button, KIND, SHAPE, SIZE } from "baseui/button";
import { StatefulTooltip, PLACEMENT } from "baseui/tooltip";

type Placement = (typeof PLACEMENT)[keyof typeof PLACEMENT];

interface Props {
  /** Read out by screen readers and shown as the tooltip. */
  label: string;
  onClick: () => void;
  children: ReactNode;
  placement?: Placement;
  expanded?: boolean;
  controls?: string;
  /** Shows a small warning dot in the top right corner. */
  dot?: boolean;
}

/** A round icon-only button whose name appears as a tooltip on hover and keyboard focus. */
export function IconButton({ label, onClick, children, placement = PLACEMENT.right, expanded, controls, dot }: Props) {
  const [css, theme] = useStyletron();
  return (
    <StatefulTooltip content={label} placement={placement} showArrow accessibilityType="tooltip"
                     onMouseEnterDelay={300} overrides={{ Body: { style: { zIndex: 20 } } }}>
      <Button kind={KIND.tertiary} size={SIZE.compact} shape={SHAPE.circle} onClick={onClick}
              aria-label={label} aria-expanded={expanded} aria-controls={controls}
              overrides={{ BaseButton: { style: { position: "relative" } } }}>
        {children}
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
