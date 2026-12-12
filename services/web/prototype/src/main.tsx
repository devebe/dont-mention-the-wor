import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Client as Styletron } from "styletron-engine-atomic";
import { Provider as StyletronProvider } from "styletron-react";
import { BaseProvider } from "baseui";
import "@fontsource/fira-sans/400.css";
import "@fontsource/fira-sans/600.css";
import "@fontsource/fira-sans/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import { darkTheme, lightTheme } from "./theme";
import { App } from "./App";

const engine = new Styletron();
const THEME_KEY = "wor-chat-test:baseweb-theme";

function Root() {
  const [dark, setDark] = useState(localStorage.getItem(THEME_KEY) === "dark");
  const toggle = (value: boolean) => {
    localStorage.setItem(THEME_KEY, value ? "dark" : "light");
    setDark(value);
  };
  return (
    <StyletronProvider value={engine}>
      <BaseProvider theme={dark ? darkTheme : lightTheme}>
        <App dark={dark} onDarkChange={toggle} />
      </BaseProvider>
    </StyletronProvider>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><Root /></StrictMode>);
