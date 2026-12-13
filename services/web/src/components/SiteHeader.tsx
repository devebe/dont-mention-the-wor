import { useStyletron } from "baseui";
import { Switch } from "baseui/switch";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";
import { MOTION, NO_MOTION } from "../theme";

interface Props {
  dark: boolean;
  onDarkChange: (dark: boolean) => void;
  /** Left padding, to keep clear of the side panel while it floats over the top left corner. */
  inset?: string;
}

/** Site name, that it is not an official source, the light/dark switch. */
export function SiteHeader({ dark, onDarkChange, inset }: Props) {
  const [css, theme] = useStyletron();
  return (
    <header className={css({
      display: "flex", justifyContent: "space-between", alignItems: "center", gap: theme.sizing.scale500,
      paddingTop: theme.sizing.scale500, paddingBottom: theme.sizing.scale500, paddingRight: theme.sizing.scale600,
      paddingLeft: inset ?? theme.sizing.scale600, transitionProperty: "padding-left", ...MOTION, ...NO_MOTION,
      borderBottom: `1px solid ${theme.colors.borderOpaque}`,
    })}>
      <div className={css({ display: "flex", alignItems: "center", gap: theme.sizing.scale400, minWidth: 0 })}>
        <div className={css({ minWidth: 0 })}>
          <HeadingSmall as="h1" margin="0" overrides={{ Block: { style: {
            hyphens: "auto", // the page is lang="nl", so "medezeggenschap" can break
            "@media (max-width: 767px)": theme.typography.HeadingXSmall,
          } } }}>Raad bij medezeggenschap</HeadingSmall>
          <ParagraphSmall margin="0" color={theme.colors.contentTertiary}>
            Vragen over de WOR. Geen officiële bron en geen juridisch advies.
          </ParagraphSmall>
        </div>
      </div>
      <Switch checked={dark} onChange={(e) => onDarkChange(e.target.checked)}>Donker</Switch>
    </header>
  );
}
