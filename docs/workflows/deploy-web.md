# Workflow: deploy-web

_Deploy the website (`services/web`) to Cloudflare, or run it locally._

- Owner: _(fill in)_
- Trigger: by hand, after a change to `services/web/` (not `prototype/`)
- Inputs: wrangler logged in to the Cloudflare account (`npx wrangler login`); the chat Worker
  deployed (`deploy-chat-worker.md`)
- Outputs: the Worker `chat` at `https://orchat.devebe.nl` (the old
  `https://chat.raadbijmedezeggenschap.workers.dev` redirects there; ADR 0012)

What it does, step by step: `docs/explainers/web.md`. Node.js 20 or later.

## Run locally
```
cd services/web
npm ci
npm test               # the site's tests
npm run dev            # http://localhost:5173, talks to the deployed chat
```
The dev server forwards `/api/*` to the deployed chat (`vite.config.ts`). Questions count towards the
same daily limits as on the live site. To use a local chat Worker instead:
`CHAT_PROXY_TARGET=http://localhost:8787 npm run dev`.

## Deploy
```
cd services/web
npm ci
npm run deploy         # type check, build into dist/, wrangler deploy
```

## First-time setup / a new address
The site and the chat share one address: the site is the custom domain in `wrangler.jsonc`
(`routes`), and the chat has a route for `/api/*` on the same host
(`services/chat/worker/wrangler.jsonc`). When the address changes:
1. Change `routes` here, the chat's route, `CANONICAL_HOST` in `worker/index.ts`, and add the
   address to the chat's `ALLOWED_ORIGINS`.
2. The domain must be active in Cloudflare (`manage-domain.md`).
3. Deploy the site **first** (it creates the custom domain and its DNS record), then the chat.

## Verification
- `https://chat.raadbijmedezeggenschap.workers.dev/` redirects to `https://orchat.devebe.nl/`.
- The page loads at `https://orchat.devebe.nl`, in Public Sans. The side panel is a small card in the top left;
  ☰ opens it with the conversations (on a phone full screen); hovering ☰ and the pencil shows "Menu uitklappen" and "Nieuw gesprek".
- "Nog … van 20 vragen vandaag" shows at the bottom of the expanded side panel.
- A known question ("Wanneer heeft de ondernemingsraad instemmingsrecht?") gets an answer with
  sources and the disclaimer.
- A follow-up ("En als de OR weigert?") shows "Begrepen als: …".

## Failure handling
- **"De chat is niet bereikbaar"** on every question: open `https://orchat.devebe.nl/api/limits`.
  If that shows the page instead of JSON, the chat's route is missing: deploy the chat. If it is
  JSON, check the browser console.
- **Bad deploy**: `npx wrangler rollback` in `services/web`.

## Do not deploy the prototype
`services/web/prototype` uses the same Worker name (`chat`): deploying it would replace this site.
