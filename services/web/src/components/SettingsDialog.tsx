import { useId, type ReactElement } from "react";
import { useStyletron } from "baseui";
import { Icon, type IconProps } from "baseui/icon";
import { Modal, ModalBody, ModalHeader, ROLE, SIZE } from "baseui/modal";
import { corners, isDark, RADIUS, type ThemePreference } from "../theme";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  themePreference: ThemePreference;
  onThemeChange: (value: ThemePreference) => void;
}

/** Settings for this browser. For now one section, "Weergave", with the theme. */
export function SettingsDialog({ isOpen, onClose, themePreference, onThemeChange }: Props) {
  const [css, theme] = useStyletron();
  return (
    <Modal isOpen={isOpen} onClose={onClose} role={ROLE.dialog} size={SIZE.default} closeable animate autoFocus
           overrides={{
             Root: { style: { zIndex: 30 } }, // above the phone panel (15) and menus/tooltips (20)
             Dialog: { style: { ...corners(RADIUS.card), maxWidth: "calc(100vw - 16px)" } },
           }}>
      <ModalHeader>Instellingen</ModalHeader>
      <ModalBody>
        <section aria-labelledby="settings-appearance">
          <h3 id="settings-appearance" className={css({ ...theme.typography.LabelMedium, color: theme.colors.contentPrimary, marginTop: 0, marginBottom: theme.sizing.scale300 })}>
            Weergave
          </h3>
          <ThemeChoice value={themePreference} onChange={onThemeChange} />
        </section>
      </ModalBody>
    </Modal>
  );
}

const OPTIONS: { value: ThemePreference; label: string; icon: (p: Pick<IconProps, "size">) => ReactElement }[] = [
  { value: "light", label: "Licht", icon: SunIcon },
  { value: "dark", label: "Donker", icon: MoonIcon },
  { value: "system", label: "Systeem", icon: MonitorIcon },
];

const TRACK = 44; // segments are 36px, 4px inside the track
const PAD = 4;

/**
 * Light, dark or system as a segmented control: a grey track (8px corners) with three segments
 * (4px corners, concentric); the chosen one is raised. Native radio buttons underneath, so arrow keys,
 * Tab and screen readers work as for any radio group.
 */
export function ThemeChoice({ value, onChange }: { value: ThemePreference; onChange: (v: ThemePreference) => void }) {
  const [css, theme] = useStyletron();
  const name = useId();
  const dark = isDark(theme);
  return (
    <fieldset className={css({ border: 0, margin: 0, padding: 0, minWidth: 0 })}>
      <legend className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, padding: 0, marginBottom: theme.sizing.scale300 })}>
        Thema
      </legend>
      <div className={css({
        display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: `${PAD}px`, padding: `${PAD}px`,
        height: `${TRACK}px`, boxSizing: "border-box", ...corners(RADIUS.control),
        backgroundColor: dark ? theme.colors.backgroundTertiary : theme.colors.backgroundSecondary,
      })}>
        {OPTIONS.map(({ value: v, label, icon: Glyph }) => {
          const on = v === value;
          return (
            <label key={v} className={css({
              ...theme.typography.LabelSmall, position: "relative", cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center", gap: theme.sizing.scale200,
              ...corners(RADIUS.nested),
              color: on ? theme.colors.contentPrimary : theme.colors.contentSecondary,
              backgroundColor: on ? (dark ? theme.colors.backgroundSecondary : theme.colors.backgroundPrimary) : "transparent",
              boxShadow: on ? theme.lighting.shadow400 : "none",
              transitionProperty: "background-color, color, box-shadow", transitionDuration: "150ms",
              ":hover": on ? {} : { color: theme.colors.contentPrimary },
              ":has(input:focus-visible)": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "1px" },
            })}>
              <input type="radio" name={name} value={v} checked={on} onChange={() => onChange(v)}
                     className={css({ position: "absolute", opacity: 0, width: "1px", height: "1px", margin: 0, pointerEvents: "none" })} />
              <Glyph size={16} />
              <span>{label}</span>
            </label>
          );
        })}
      </div>
      <p className={css({ ...theme.typography.ParagraphXSmall, color: theme.colors.contentTertiary, marginTop: theme.sizing.scale300, marginBottom: 0 })}>
        {value === "system" ? "Volgt de instelling van uw computer of telefoon." : "Onthouden in deze browser."}
      </p>
    </fieldset>
  );
}

// Icons after Feather's "sun", "moon" and "monitor" (MIT).
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export function SunIcon({ size }: Pick<IconProps, "size">) {
  return (
    <Icon viewBox="0 0 24 24" size={size}>
      <circle cx="12" cy="12" r="4" {...stroke} />
      <path {...stroke} d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </Icon>
  );
}

export function MoonIcon({ size }: Pick<IconProps, "size">) {
  return (
    <Icon viewBox="0 0 24 24" size={size}>
      <path {...stroke} d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </Icon>
  );
}

export function MonitorIcon({ size }: Pick<IconProps, "size">) {
  return (
    <Icon viewBox="0 0 24 24" size={size}>
      <rect x="2" y="3" width="20" height="14" rx="2" {...stroke} />
      <path {...stroke} d="M8 21h8M12 17v4" />
    </Icon>
  );
}
