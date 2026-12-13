import { useStyletron } from "baseui";
import { Switch } from "baseui/switch";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";

interface Props { dark: boolean; onDarkChange: (dark: boolean) => void }

/** Site name, that it is not an official source, the light/dark switch . */
export function SiteHeader({ dark, onDarkChange }: Props) {
  const [css, theme] = useStyletron();
  return (
    <header className={css({
      display: "flex", justifyContent: "space-between", alignItems: "center", gap: theme.sizing.scale500,
      padding: `${theme.sizing.scale500} ${theme.sizing.scale600}`, borderBottom: `1px solid ${theme.colors.borderOpaque}`,
    })}>
      <div className={css({ display: "flex", alignItems: "center", gap: theme.sizing.scale400, minWidth: 0 })}>
        <div className={css({ minWidth: 0 })}>
          <HeadingSmall as="h1" margin="0">Raad bij medezeggenschap</HeadingSmall>
          <ParagraphSmall margin="0" color={theme.colors.contentTertiary}>
            Vragen over de WOR. Geen officiële bron en geen juridisch advies.
          </ParagraphSmall>
        </div>
      </div>
      <Switch checked={dark} onChange={(e) => onDarkChange(e.target.checked)}>Donker</Switch>
    </header>
  );
}
