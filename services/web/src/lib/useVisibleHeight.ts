import { useEffect } from "react";

/** The CSS variable with the height of the visible part of the window, e.g. `var(--app-height, 100dvh)`. */
export const APP_HEIGHT = "--app-height";

/**
 * Keeps the page the height of what is visible, so the question box stays just above a phone's
 * on-screen keyboard. `100dvh` does not shrink when the keyboard opens (on iPhones), so the browser
 * shifts the whole page up to show the focused box, and the box ends up out of view. This follows
 * the visual viewport (the part not covered by the keyboard) and undoes that shift.
 */
export function useVisibleHeight(win: Window = window): void {
  useEffect(() => {
    const viewport = win.visualViewport;
    if (!viewport) return; // old browsers: 100dvh as before
    const root = win.document.documentElement;
    const update = () => {
      root.style.setProperty(APP_HEIGHT, `${Math.round(viewport.height)}px`);
      // The page fits the visible part exactly, so the browser has no reason to have scrolled it.
      if (win.scrollY !== 0) win.scrollTo(0, 0);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      root.style.removeProperty(APP_HEIGHT);
    };
  }, [win]);
}
