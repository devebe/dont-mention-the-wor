# 0010 – Web front end: React with Base Web (supersedes 0009)

- Status: accepted
- Date: 2026-12-12
- Supersedes: 0009 (design system and "no framework"; the hosting part is kept)

## Context
Decision 0009 chose Vite + TypeScript without a framework and NL Design System. Three versions of
the same test page were then built against the live chat (plain HTML, NL Design System, Base Web)
and compared side by side. Base Web was preferred.

Base Web (`baseui`, by Uber) is a complete React component library with light and dark themes. Its
repository says Uber is limiting its engagement with the open-source project while still mirroring
internal development; releases continue (18.2.0, September 2026).

## Decision
- **Hosting (unchanged from 0009):** a separate Cloudflare Worker, `wor-web`, serving the built
  static files. Its address is added to the chat Worker's `ALLOWED_ORIGINS`.
- **Build:** Vite + TypeScript + **React**; tests with vitest.
- **Components: Base Web** (`baseui`), styled through Styletron as Base Web requires.
- **Our own look:** a theme built with Base Web's theme functions (our colours, type and spacing),
  not Uber's branding or fonts. Light and dark from the start. The site says who makes it and that
  it is not an official source.
- **Type:** Fira Sans for all text, at its default letter-spacing (amended 2026-12-15: back to Fira
  Sans after a day of Public Sans, 2026-12-14 to 2026-12-15. Before that it was Fira Sans; Sora and
  Public Sans were tried first; Sora was too rounded, and the tightened tracking tried with them was
  dropped).
  A serif for the body text of the AI's answer only: Newsreader Light (300), self-hosted so it
  looks the same in every browser; on phones (below 768px wide) Regular (400), as Light read too
  thin there. Its x-height (0.426 em) is smaller than Fira Sans's
  (0.527 em), so it is set at 18.5px on a 26px line (letter-spacing +0.0085em, i.e. 0.85%; 1.5% until 2026-12-15), which
  brings its x-height (7.9px) close to that of the 16px Fira Sans body text (8.4px). An exact
  match (19.8px) looked too big by eye. (The size was chosen against Public Sans, 0.517 em, and kept.) The serif sets the answer apart from the interface; the
  sources, the question and everything else stay in Fira Sans. (Amended 2026-12-14. Regular (400)
  was tried on larger screens and read too heavy there. Source Serif 4, Literata, Merriweather, IBM Plex Serif, Playfair,
  Fraunces and DM Serif Text were compared. System serifs were rejected: Apple's New York may not
  be served from a website and appears only in Safari on Apple devices; Times is narrow with a
  small x-height and reads as the browser default.)
  IBM Plex Mono for citations (article references, ECLIs). The source markers in the answer are
  round buttons with the number in Fira Sans (amended 2026-12-14; until then `[n]` links in
  IBM Plex Mono). Fira Sans,
  Newsreader and IBM Plex Mono are self-hosted from the site (`@fontsource` packages, SIL Open
  Font License), so visitors' browsers make no
  requests to Google.
- **Contain the dependency:** the app uses Base Web through a small set of our own components
  (answer, source list, disclaimer, conversation list). If Base Web stops being maintained, only
  those need replacing.

## Consequences
- The page ships JavaScript: the prototype was about 150 KB compressed. Fine for a chat that needs
  JavaScript anyway, but keep an eye on it.
- Upkeep risk: updates follow Uber's needs. Check the release activity when upgrading; the wrapper
  components above are the way out if needed (Base UI from the MUI team was the runner-up).
- `services/web/requirements.md` still applies in full (disclaimer, citations, conversations,
  `history`, `search_question`, no HTML from the API).
- The prototype (`baseweb-proto`, not committed) showed the components needed: side navigation,
  textarea, button with loading state, banner (disclaimer, errors), tags (grounded, source kind),
  typography, switch (theme).
