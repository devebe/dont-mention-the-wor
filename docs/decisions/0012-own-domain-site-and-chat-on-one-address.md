# 0012 – Own domain: site and chat on one address (`orchat.devebe.nl`)

- Status: proposed
- Date: 2026-12-13

## Context
The site (`chat.raadbijmedezeggenschap.workers.dev`) and the chat (`wor-llm-config.…workers.dev`)
live on two addresses. The browser therefore needs CORS permission for every question, and the
planned accounts (`docs/requirements/accounts-and-sign-in.md`) need a session cookie that the
browser sends to the API: across two addresses that is fragile (Safari and others limit such
cookies). Sending sign-in codes by email also needs a domain we control. The owner registered
`devebe.nl` (OVHcloud, DNS at Cloudflare Free; `docs/workflows/manage-domain.md`) as one personal
domain for several projects, each on its own subdomain.

## Decision
- This project lives at **`https://orchat.devebe.nl`**.
- The site Worker `chat` has `orchat.devebe.nl` as its **custom domain**.
- The chat Worker `wor-llm-config` has the **route `orchat.devebe.nl/api/*`**. On a shared hostname
  a route takes precedence over a custom domain, so the chat answers `/api/*` and the site the
  rest. Visitors reach the chat directly, so its visitor count (salted IP hash) works as before.
  Later sign-in endpoints (`/auth/*`) can be added the same way.
- The site calls the chat at the relative address `/api/chat`, no longer a full URL. In development
  Vite forwards `/api` to the deployed chat (or a local one).
- The old site address keeps working only to **redirect** (301, path kept) to the domain: a few lines
  of Worker code in front of the files (`services/web/worker/index.ts`). The chat keeps its
  `workers.dev` address for development and checks; `ALLOWED_ORIGINS` stays for that and gains the
  new address.

## Consequences
- Same origin: no CORS needed for the site; cookies for accounts will be first-party, `HttpOnly`,
  and limited to `orchat.devebe.nl` (never set for all of `devebe.nl`, so other projects on the
  domain cannot see them).
- **Conversations saved in the browser stay with the old address**: `localStorage` belongs to one
  address, so after the redirect a visitor starts with an empty list. Accepted: the site has been
  live one day and accounts will sync conversations anyway.
- The site Worker now runs code on every request (`run_worker_first`), within the free 100,000
  requests a day.
- Costs about €7 a year for the domain; the domain must be renewed (`manage-domain.md`).
- Deploy order matters once: the site first (creates the custom domain and its DNS record), then the
  chat (its route).
