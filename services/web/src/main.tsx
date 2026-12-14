import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Client as Styletron } from "styletron-engine-atomic";
import { Provider as StyletronProvider } from "styletron-react";
import { BaseProvider } from "baseui";
import "@fontsource/public-sans/400.css";
import "@fontsource/public-sans/600.css";
import "@fontsource/public-sans/700.css";
import "@fontsource/newsreader/300.css";
import "@fontsource/newsreader/400.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import { AppShell } from "./components/AppShell";
import { NARROW, useMedia } from "./lib/useMedia";
import { darkTheme, lightTheme, phoneDarkTheme, phoneLightTheme, type ThemePreference } from "./theme";

const engine = new Styletron();
const THEME_KEY = "wor-chat:theme";

/** Light, dark or "system" (follow the computer's setting): what the visitor chose last, else "system". */
function initialPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(THEME_KEY) ?? localStorage.getItem("wor-chat-test:baseweb-theme");
    if (saved === "light" || saved === "dark" || saved === "system") return saved;
  } catch { /* storage blocked: follow the system */ }
  return "system";
}

function Root() {
  const [preference, setPreference] = useState(initialPreference);
  const systemDark = useMedia("(prefers-color-scheme: dark)");
  const dark = preference === "system" ? systemDark : preference === "dark";
  const phone = useMedia(NARROW); // smaller text (PHONE_SHRINK)
  const choose = (value: ThemePreference) => {
    try { localStorage.setItem(THEME_KEY, value); } catch { /* storage full: not remembered */ }
    setPreference(value);
  };
  return (
    <StyletronProvider value={engine}>
      <BaseProvider theme={phone ? (dark ? phoneDarkTheme : phoneLightTheme) : (dark ? darkTheme : lightTheme)}>
        <AppShell themePreference={preference} onThemeChange={choose} />
      </BaseProvider>
    </StyletronProvider>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><Root /></StrictMode>);
