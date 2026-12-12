import { createDarkTheme, createLightTheme, DarkTheme, LightTheme } from "baseui";

/** Our type: Fira Sans for everything, IBM Plex Mono for citations (art. 27 lid 1 WOR, ECLI:...). */
export const SANS = "'Fira Sans', system-ui, sans-serif";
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
export const isDark = (theme: { name?: string }) => theme.name?.startsWith("dark") ?? false;
