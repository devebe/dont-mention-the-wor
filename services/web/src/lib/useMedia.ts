import { useEffect, useState } from "react";

/** Phones and narrow windows: the side panel opens over the page instead of beside it. */
export const NARROW = "(max-width: 767px)";

/** Whether a CSS media query matches, kept up to date when the window changes. */
export function useMedia(query: string): boolean {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const on = () => setMatch(list.matches);
    on();
    list.addEventListener("change", on);
    return () => list.removeEventListener("change", on);
  }, [query]);
  return match;
}
