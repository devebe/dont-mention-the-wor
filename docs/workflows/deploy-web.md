# Workflow: deploy-web

_Deploy the website (`services/web`) to Cloudflare, or run it locally._

- Owner: _(fill in)_
- Trigger: by hand, after a change to `services/web/` (not `prototype/`)
- Inputs: wrangler logged in to the Cloudflare account (`npx wrangler login`); the chat Worker
  deployed (`deploy-chat-worker.md`)
- Outputs: the Worker `chat` at `https://chat.raadbijmedezeggenschap.workers.dev`

What it does, step by step: `docs/explainers/web.md`. Node.js 20 or later.

## Run locally
```
cd services/web
npm ci
npm test               # the site's tests
npm run dev            # http://localhost:5173, talks to the deployed chat
```
`localhost:5173` is in the chat's `ALLOWED_ORIGINS`. Questions count towards the same daily limits as
on the live site. To use a local chat Worker instead: `VITE_CHAT_ENDPOINT=http://localhost:8787/api/chat npm run dev`.

## Deploy
```
cd services/web
npm ci
npm run deploy         # type check, build into dist/, wrangler deploy
```

## First-time setup / a new address
The chat only answers browsers from addresses in `ALLOWED_ORIGINS`. When the site gets a new address
(first deploy, another Worker name, a custom domain):
1. Add it to `ALLOWED_ORIGINS` in `services/chat/worker/wrangler.jsonc` (comma-separated, with
   `https://`, no trailing slash).
2. Redeploy the chat (`deploy-chat-worker.md`).

## Verification
- The page loads at the address above, in Fira Sans. The side panel is a small card in the top left;
  ☰ opens it with the conversations (on a phone full screen); hovering ☰ and the pencil shows "Menu uitklappen" and "Nieuw gesprek".
- "Nog … van 20 vragen vandaag" shows at the bottom of the expanded side panel.
- A known question ("Wanneer heeft de ondernemingsraad instemmingsrecht?") gets an answer with
  sources and the disclaimer.
- A follow-up ("En als de OR weigert?") shows "Begrepen als: …".

## Failure handling
- **"De chat is niet bereikbaar"** on every question: check the browser console for a CORS error;
  the address is missing from `ALLOWED_ORIGINS` (see above).
- **Bad deploy**: `npx wrangler rollback` in `services/web`.

## Do not deploy the prototype
`services/web/prototype` uses the same Worker name (`chat`): deploying it would replace this site.
