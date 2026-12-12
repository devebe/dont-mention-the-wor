import type { ReactNode } from "react";
import { useStyletron } from "baseui";
import { PLEX_MONO } from "../theme";

/** Citations (article numbers, ECLIs, [n] markers) in IBM Plex Mono. */
export function Citation({ children }: { children: ReactNode }) {
  const [css] = useStyletron();
  return <span className={css({ fontFamily: PLEX_MONO, fontWeight: 500 })}>{children}</span>;
}
