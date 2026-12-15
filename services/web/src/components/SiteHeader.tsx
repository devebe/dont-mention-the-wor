import { useStyletron } from "baseui";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";
import { MOTION, NO_MOTION } from "../theme";

interface Props {
  /** Left padding, to keep clear of the side panel while it floats over the top left corner. */
  inset?: string;
  /** Right padding instead, on phones, where the card floats over the top right corner. */
  insetRight?: string;
  /** Minimum height, so the content starts below the side panel card while it floats over the header. */
  minHeight?: string;
}

/** Site name and that it is not an official source. Sits at the top of the thread and scrolls away with it. (Light/dark lives under the profile › Instellingen.) */
export function SiteHeader({ inset, insetRight, minHeight }: Props) {
  const [css, theme] = useStyletron();
  return (
    <header className={css({
      display: "flex", alignItems: "center", gap: theme.sizing.scale500, flexShrink: 0,
      boxSizing: "border-box", minHeight: minHeight ?? "auto",
      paddingTop: theme.sizing.scale500, paddingBottom: theme.sizing.scale500, paddingRight: insetRight ?? theme.sizing.scale600,
      paddingLeft: inset ?? theme.sizing.scale600, transitionProperty: "padding-left, padding-right, min-height", ...MOTION, ...NO_MOTION,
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
