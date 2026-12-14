import { useStyletron } from "baseui";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";
import { MOTION, NO_MOTION } from "../theme";

interface Props {
  /** Left padding, to keep clear of the side panel while it floats over the top left corner. */
  inset?: string;
}

/** Site name and that it is not an official source. (Light/dark lives under the profile › Instellingen.) */
export function SiteHeader({ inset }: Props) {
  const [css, theme] = useStyletron();
  return (
    <header className={css({
      display: "flex", alignItems: "center", gap: theme.sizing.scale500,
      paddingTop: theme.sizing.scale500, paddingBottom: theme.sizing.scale500, paddingRight: theme.sizing.scale600,
      paddingLeft: inset ?? theme.sizing.scale600, transitionProperty: "padding-left", ...MOTION, ...NO_MOTION,
      borderBottom: `1px solid ${theme.colors.borderOpaque}`,
    })}>
      <div className={css({ minWidth: 0 })}>
        <HeadingSmall as="h1" margin="0" overrides={{ Block: { style: {
          hyphens: "auto", // the page is lang="nl", so "medezeggenschap" can break
          "@media (max-width: 767px)": theme.typography.HeadingXSmall,
        } } }}>Raad bij medezeggenschap</HeadingSmall>
        <ParagraphSmall margin="0" color={theme.colors.contentTertiary}>
          Vragen over de WOR. Geen officiële bron en geen juridisch advies.
        </ParagraphSmall>
      </div>
    </header>
  );
}
