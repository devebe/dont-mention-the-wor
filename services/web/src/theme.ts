import { createDarkTheme, createLightTheme, DarkTheme, LightTheme } from "baseui";

/** Our type: Fira Sans for everything, Newsreader Light (300) for the body of the AI's answer
 * (not the sources), IBM Plex Mono for citations (art. 27 lid 1 WOR, ECLI:...); the round source
 * markers in the answer use Fira Sans. All self-hosted, so
 * the answer looks the same in every browser (no system fonts such as New York or Times). */
export const SANS = "'Fira Sans', system-ui, sans-serif";
export const SERIF = "'Newsreader', Georgia, serif";

/** The type of the answer text: Newsreader Light at 18.5px, close to the x-height of Fira Sans at
 * 16px (the other body text). From the fonts' OS/2 tables: x-height Fira Sans 0.527 em, Newsreader
 * 0.426 em, so an exact match would be 16 × 0.527 / 0.426 ≈ 19.8px; that looked too big by eye, and
 * 18.5px gives 7.9px against 8.4px. (Chosen with Public Sans, 0.517 em; kept for Fira Sans.) Line height 26px (≈ 1.4); letters 0.85% of the size further
 * apart. On phones (the NARROW breakpoint, max-width 767px) Light reads too thin, so there it is
 * Regular (400), and 1px smaller (17.5px on 24.5px, see PHONE_SHRINK); the browser downloads only the weight it uses. */
export const ANSWER_FONT = {
  fontFamily: SERIF, fontWeight: 300, fontSize: "18.5px", lineHeight: "26px", letterSpacing: "0.0085em",
  "@media (max-width: 767px)": { fontWeight: 400, fontSize: "17.5px", lineHeight: "24.5px" }, // PHONE_SHRINK smaller
};
export const PLEX_MONO = "'IBM Plex Mono', ui-monospace, monospace";

type Typography = typeof LightTheme.typography;

/** On phones (the NARROW breakpoint) all text is this many px smaller, line heights 1.5× that, so the
 * spacing stays in proportion. Done with a separate phone theme (phoneLightTheme, phoneDarkTheme), as
 * Base Web's text components read only the sizes from the theme, not media queries in it. The question
 * box keeps 16px: smaller makes iPhones zoom in on focus. */
export const PHONE_SHRINK = 1;
const px = (value: unknown, by: number) => typeof value === "string" && value.endsWith("px") ? `${Number.parseFloat(value) - by}px` : value;

function withFonts(typography: Typography, shrink = 0): Typography {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(typography)) {
    out[key] = value && typeof value === "object" && "fontFamily" in value
      ? {
          ...value, fontFamily: key.startsWith("Mono") ? PLEX_MONO : SANS,
          fontSize: px(value.fontSize, shrink), lineHeight: px(value.lineHeight, shrink * 1.5),
        }
      : value;
  }
  return out as Typography;
}

export const lightTheme = createLightTheme({ typography: withFonts(LightTheme.typography) });
export const darkTheme = createDarkTheme({ typography: withFonts(DarkTheme.typography) });
export const phoneLightTheme = createLightTheme({ typography: withFonts(LightTheme.typography, PHONE_SHRINK) });
export const phoneDarkTheme = createDarkTheme({ typography: withFonts(DarkTheme.typography, PHONE_SHRINK) });

/** Background of the question bubble. Light: a pale blue under dark text; dark: a muted navy under
 * light text (both well above WCAG AA contrast). */
export const QUESTION_BUBBLE = { light: "#E7F0FD", dark: "#1C3150" };
/** What the visitor picked under Instellingen › Weergave; "system" follows `prefers-color-scheme`. */
export type ThemePreference = "light" | "dark" | "system";

export const isDark = (theme: { name?: string }) => theme.name?.startsWith("dark") ?? false;

/** Motion for the side panel opening and closing (and what moves with it): 400ms, easing in and out,
 * so the change is visible throughout. */
export const MOTION = { transitionDuration: "400ms", transitionTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)" };
/** Visitors who ask their system for less motion get none. */
export const NO_MOTION = { "@media (prefers-reduced-motion: reduce)": { transitionDuration: "0ms" } };

/**
 * How a newly arrived answer appears: each part fades in while rising 6px, one after another
 * (`step` × 70ms, the 12th step and later together, so a long answer is never slow). None for
 * visitors who ask for less motion.
 */
export const REVEAL_STEP_MS = 70;
export function reveal(step: number) {
  return {
    animationName: { from: { opacity: 0, transform: "translateY(6px)" }, to: { opacity: 1, transform: "none" } },
    animationDuration: "400ms", animationTimingFunction: MOTION.transitionTimingFunction,
    animationDelay: `${Math.min(step, 12) * REVEAL_STEP_MS}ms`, animationFillMode: "both",
    "@media (prefers-reduced-motion: reduce)": { animationName: "none" },
  } as const;
}

/** Corner radii, concentric: the side panel card is 16px; controls sit 8px inside it, so 16 − 8 = 8px;
 * what sits 4px inside a control (the "⋯" button and the rename field in a conversation row) is
 * 8 − 4 = 4px. */
export const RADIUS = { card: "16px", control: "8px", nested: "4px" };

/**
 * Rounded corners as squircles (a superellipse, close to Apple's "continuous" corners) where the
 * browser supports CSS `corner-shape` (Chrome and Edge 139+); elsewhere ordinary rounded corners.
 * The cast: TypeScript's CSS types do not know `corner-shape` yet.
 */
export function corners(radius: string | number): Record<string, string | number> {
  return {
    borderTopLeftRadius: radius, borderTopRightRadius: radius, borderBottomLeftRadius: radius, borderBottomRightRadius: radius,
    cornerShape: "squircle",
  };
}

/** Frosted glass: the page colour at 50% opacity with a 32px blur of what lies behind. Used by the
 * collapsed side panel card. (The question box's strip fades colour and blur in from top to bottom
 * instead, see QuestionForm.) */
export function glass(pageColor: string): Record<string, string> {
  return {
    backgroundColor: `color-mix(in srgb, ${pageColor} 50%, transparent)`,
    backdropFilter: "blur(32px)",
    WebkitBackdropFilter: "blur(32px)",
  };
}

/** A thin outline that shows on the page in light and dark mode (the theme's own border grey equals
 * the input fill, so it would not show): tertiary text grey mixed into the fill, ~#575757 dark,
 * ~#BFBFBF light. Used by the question box and the collapsed side panel card. */
export function outlineColor(colors: { contentTertiary: string; inputFill: string }): string {
  return `color-mix(in srgb, ${colors.contentTertiary} 35%, ${colors.inputFill})`;
}
