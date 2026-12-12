import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { Client as Styletron } from "styletron-engine-atomic";
import { Provider as StyletronProvider } from "styletron-react";
import { BaseProvider } from "baseui";
import { lightTheme } from "../src/theme";

export function renderWithTheme(ui: ReactElement) {
  return render(
    <StyletronProvider value={new Styletron()}>
      <BaseProvider theme={lightTheme}>{ui}</BaseProvider>
    </StyletronProvider>,
  );
}
