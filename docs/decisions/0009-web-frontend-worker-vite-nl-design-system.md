# 0009 – Web front end: own Worker, Vite + TypeScript, NL Design System with a neutral theme

- Status: superseded by 0010 (React + Base Web); the hosting decision is kept there
- Date: 2026-12-12

## Context
`services/web` is the site where works council members ask the chat (contract `chat-api` 0.2).
A throwaway test page showed what it needs (`services/web/requirements.md`): conversations kept in
the browser, follow-ups with `history`, clickable citations, the disclaimer on every answer. The
README also plans an article viewer later. Everything else runs on Cloudflare (decision 0007).
Open question in `docs/architecture.md`: hosting of the web front end.

## Decision
- **Hosting:** a separate Cloudflare Worker, `wor-web`, that serves the built static files
  (Workers static assets). Free; same account and tooling as the chat. The site and the chat deploy
  independently, and the boundary between them stays the `chat-api` contract. The site's address is
  added to the chat Worker's `ALLOWED_ORIGINS`.
- **Build:** Vite + TypeScript, no UI framework. Tests with vitest, as in the chat Worker. A
  framework can be added later if the site grows beyond what plain TypeScript handles well.
- **Design system: NL Design System**, the open design system of the Dutch public sector: CSS
  components that need no framework, built for accessibility (target: WCAG 2.2 AA), and familiar
  patterns for a Dutch audience.
- **Own neutral theme, never a government one.** The site is an independent project, not a
  government service. It uses its own design tokens, its own name and no government logos, the
  Rijkshuisstijl, or the theme of any organisation that publishes in NL Design System. Text on the
  site says plainly who makes it and that it is not an official source (with the disclaimer).

## Consequences
- We maintain a small set of design tokens (colours, type, spacing) ourselves; components come from
  NL Design System packages and follow its upgrades.
- NL Design System has no ready-made chat component: the conversation view is built from its basic
  components (form fields, buttons, alerts, lists) plus our own layout.
- Two Workers to deploy, each with its own runbook; a change to `chat-api` must be rolled out to the
  chat first, then the web.
- Choosing which NL Design System packages to use (community or candidate components) is part of
  the first `services/web` implementation, recorded in its explainer.
