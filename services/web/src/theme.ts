import { createDarkTheme, createLightTheme, DarkTheme, LightTheme } from "baseui";

/** Our type: Public Sans for everything, IBM Plex Mono for citations (art. 27 lid 1 WOR, ECLI:...). */
export const SANS = "'Public Sans', system-ui, sans-serif";
export const PLEX_MONO = "'IBM Plex Mono', ui-monospace, monospace";

type Typography = typeof LightTheme.typography;

function withFonts(typography: Typography): Typography {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(typography)) {
    out[key] = value && typeof value === "object" && "fontFamily" in value
      ? { ...value, fontFamily: key.startsWith("Mono") ? PLEX_MONO : SANS }
      : value;
  }
  return out as Typography;
}

export const lightTheme = createLightTheme({ typography: withFonts(LightTheme.typography) });
export const darkTheme = createDarkTheme({ typography: withFonts(DarkTheme.typography) });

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
