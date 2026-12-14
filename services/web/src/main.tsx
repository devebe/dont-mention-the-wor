import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Client as Styletron } from "styletron-engine-atomic";
import { Provider as StyletronProvider } from "styletron-react";
import { BaseProvider } from "baseui";
import "@fontsource/public-sans/400.css";
import "@fontsource/public-sans/600.css";
import "@fontsource/public-sans/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import { AppShell } from "./components/AppShell";
import { darkTheme, lightTheme } from "./theme";

const engine = new Styletron();
const THEME_KEY = "wor-chat:theme";

/** Light or dark: what the visitor chose last, else what their system prefers. */
function initialDark(): boolean {
  const saved = localStorage.getItem(THEME_KEY) ?? localStorage.getItem("wor-chat-test:baseweb-theme");
  if (saved) return saved === "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function Root() {
  const [dark, setDark] = useState(initialDark);
  const toggle = (value: boolean) => {
    localStorage.setItem(THEME_KEY, value ? "dark" : "light");
    setDark(value);
  };
  return (
    <StyletronProvider value={engine}>
      <BaseProvider theme={dark ? darkTheme : lightTheme}>
        <AppShell dark={dark} onDarkChange={toggle} />
      </BaseProvider>
    </StyletronProvider>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><Root /></StrictMode>);
