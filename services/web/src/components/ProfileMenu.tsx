import { useState } from "react";
import { useStyletron } from "baseui";
import { ChevronUp, Icon, type IconProps } from "baseui/icon";
import { StatefulMenu } from "baseui/menu";
import { Popover, PLACEMENT } from "baseui/popover";
import { corners, MOTION, NO_MOTION, RADIUS, type ThemePreference } from "../theme";
import { ICON, useIconButtonSize } from "./IconButton";
import { SettingsDialog } from "./SettingsDialog";

interface Props {
  themePreference: ThemePreference;
  onThemeChange: (value: ThemePreference) => void;
}

const ITEMS = [{ id: "settings", label: "Instellingen" }];

/**
 * The visitor's profile at the bottom of the side panel: a 40px row (icon in the same place as the
 * buttons at the top) that opens a menu with "Instellingen". Until sign-in is built (accounts-api,
 * ADR 0013) every visitor is "Gast"; signing in and out will join this menu.
 */
export function ProfileMenu({ themePreference, onThemeChange }: Props) {
  const [css, theme] = useStyletron();
  const [menu, setMenu] = useState(false);
  const [settings, setSettings] = useState(false);
  const size = useIconButtonSize();
  const inset = `${(size - ICON) / 2}px`; // 10px (12px on phones): the icon lines up with ☰ and the pencil

  return (
    <>
      <Popover isOpen={menu} onClick={() => setMenu((m) => !m)} placement={PLACEMENT.topLeft}
               onClickOutside={() => setMenu(false)} onEsc={() => setMenu(false)}
               focusLock autoFocus returnFocus overrides={{ Body: { style: { zIndex: 20 } } }}
               content={<StatefulMenu items={ITEMS} onItemSelect={() => { setMenu(false); setSettings(true); }}
                                      overrides={{ List: { style: { minWidth: "200px" } } }} />}>
        <button type="button" aria-haspopup="menu" aria-expanded={menu} aria-label="Profiel: Gast"
                className={css({
                  ...theme.typography.LabelMedium, display: "flex", alignItems: "center", width: "100%",
                  height: `${size}px`, paddingTop: 0, paddingBottom: 0, paddingLeft: inset, paddingRight: inset,
                  border: 0, cursor: "pointer", color: theme.colors.contentPrimary, textAlign: "left",
                  ...corners(RADIUS.control),
                  backgroundColor: menu ? theme.colors.backgroundTertiary : "transparent",
                  ":hover": { backgroundColor: theme.colors.backgroundTertiary },
                  ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "-2px" },
                  transitionProperty: "background-color", ...MOTION, ...NO_MOTION,
                })}>
          <span aria-hidden="true" className={css({
            display: "flex", flexShrink: 0, alignItems: "center", justifyContent: "center",
            width: `${ICON}px`, height: `${ICON}px`, color: theme.colors.contentSecondary,
          })}>
            <UserIcon size={ICON} />
          </span>
          <span aria-hidden="true" className={css({ flex: 1, minWidth: 0, marginLeft: theme.sizing.scale400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" })}>
            Gast
          </span>
          <ChevronUp size={20} aria-hidden="true" color={theme.colors.contentTertiary} />
        </button>
      </Popover>
      <SettingsDialog isOpen={settings} onClose={() => setSettings(false)}
                      themePreference={themePreference} onThemeChange={onThemeChange} />
    </>
  );
}

/** A person in a circle. Lines after Feather's "user" icon (MIT). */
function UserIcon({ size }: Pick<IconProps, "size">) {
  const s = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <Icon viewBox="0 0 24 24" size={size}>
      <circle cx="12" cy="12" r="10" {...s} />
      <circle cx="12" cy="10" r="3" {...s} />
      <path {...s} d="M6.17 18.86a7 7 0 0 1 11.66 0" />
    </Icon>
  );
}
