import { useStyletron } from "baseui";
import { MOTION, NO_MOTION } from "../theme";

interface Props {
  /** Left padding, to keep clear of the side panel while it floats over the top left corner. */
  inset?: string;
  /** Right padding instead, on phones, where the card floats over the top right corner. */
  insetRight?: string;
  /** Minimum height, so the content starts below the side panel card while it floats over the header. */
  minHeight?: string;
  /** The open conversation's title; left out for a new, empty conversation. */
  title?: string;
}

const LOGO = 48; // px

/** Screen readers only: the site name stays the page's h1, as the logo is a picture. */
const READER_ONLY = {
  position: "absolute", width: "1px", height: "1px", padding: 0, margin: "-1px",
  overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap", border: 0,
} as const;

/**
 * The logo, then the open conversation's title on one line, centred in the room to its right, (cut off with "…" when too long). The
 * site name is the logo's (and a hidden h1's) text. Sits at the top of the thread and scrolls away with it.
 */
export function SiteHeader({ inset, insetRight, minHeight, title }: Props) {
  const [css, theme] = useStyletron();
  return (
    <header className={css({
      display: "flex", alignItems: "center", gap: theme.sizing.scale500, flexShrink: 0,
      boxSizing: "border-box", minHeight: minHeight ?? "auto",
      paddingTop: theme.sizing.scale500, paddingBottom: theme.sizing.scale500, paddingRight: insetRight ?? theme.sizing.scale600,
      paddingLeft: inset ?? theme.sizing.scale600, transitionProperty: "padding-left, padding-right, min-height", ...MOTION, ...NO_MOTION,
      borderBottom: `1px solid ${theme.colors.borderOpaque}`,
    })}>
      <h1 className={css(READER_ONLY)}>Raad bij medezeggenschap</h1>
      {/* The logo (public/logo.svg), 48px. */}
      <img src="/logo.svg" alt="Raad bij medezeggenschap" width={LOGO} height={LOGO} className={css({ flexShrink: 0, display: "block" })} />
      {title && (
        <h2 className={css({
          ...theme.typography.ParagraphMedium, // body text size, regular weight
          margin: 0, minWidth: 0, color: theme.colors.contentPrimary,
          flex: 1, textAlign: "center", // centred in the room between the logo and the floating menu card
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
        })} title={title}>{title}</h2>
      )}
    </header>
  );
}
