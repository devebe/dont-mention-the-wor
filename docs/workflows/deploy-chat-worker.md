# Workflow: deploy-chat-worker

_Deploy the chat Worker (`services/chat/worker`) to Cloudflare, or run it locally._

- Owner: _(fill in)_
- Trigger: by hand, after a change to `services/chat/worker/` (code, prompt, limits, model)
- Inputs: a Cloudflare account; secrets `NEO4J_QUERY_URL`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`,
  `NEO4J_DATABASE`, `VISITOR_SALT`; a filled vector index (`update-chat-index.md`)
- Outputs: the Worker `wor-llm-config` serving `POST /api/chat` at `https://orchat.devebe.nl/api/chat`
  (route, ADR 0012) and at `https://wor-llm-config.raadbijmedezeggenschap.workers.dev/api/chat`
  (`docs/contracts/chat-api.md`)

What it does, step by step: `docs/explainers/chat-worker.md`. Node.js 20 or later is needed (`npm`).

## Run locally
```
cd services/chat/worker
npm ci
cp .dev.vars.example .dev.vars     # fill in; never commit .dev.vars
npm test && npm run typecheck
npx wrangler login                 # Workers AI and Vectorize have no local version: dev uses your account
npm run dev                        # http://localhost:8787/api/chat
curl -s localhost:8787/api/chat -H 'Content-Type: application/json' \
  -d '{"question":"Wanneer heeft de ondernemingsraad instemmingsrecht?"}'
```
Questions asked locally count towards the same free daily allocation.

## First-time setup
1. Vector index: see `update-chat-index.md` (create `wor-chat`, push).
2. Secrets, once per Worker:
   ```
   npx wrangler secret put NEO4J_QUERY_URL   # https://<instance id>.databases.neo4j.io (no /db/... path)
   npx wrangler secret put NEO4J_USERNAME
   npx wrangler secret put NEO4J_PASSWORD
   npx wrangler secret put NEO4J_DATABASE    # on Aura Free: the instance id, not "neo4j"
   npx wrangler secret put VISITOR_SALT      # a long random string, e.g. `openssl rand -hex 32`
   npx wrangler secret put ADMIN_TOKEN       # optional: turns on the limit reset (reset-usage-limit.md)
   ```
   The Neo4j values are the same as `NEO4J_USERNAME`/`NEO4J_PASSWORD`/`NEO4J_DATABASE` in `.env`; the URL is the
   host part of `NEO4J_URI` with `https://` instead of `neo4j+s://`.
3. Set `ALLOWED_ORIGINS` in `wrangler.jsonc` to the website's address(es).
4. The route `orchat.devebe.nl/api/*` needs the domain active in Cloudflare and the site deployed
   on it first (`deploy-web.md`).

## Deploy
```
cd services/chat/worker
npm ci && npm test && npm run typecheck
npx wrangler deploy
```

## Verification
- `curl` a known question against the deployed URL: `grounded: true`, sources include the expected
  article, `disclaimer` present.
- A nonsense question ("Wat is de hoofdstad van Peru?") gives `grounded: false`.
- `npx wrangler tail` shows no errors while you do this.

## Changing limits, model or instructions
- Limits and model: `vars` in `wrangler.jsonc`. Stay within the free allocation: one answer is
  roughly 100–150 neurons, so `DAILY_LIMIT_TOTAL` × 150 should stay under 10,000.
- Instructions: `src/prompt.ts`; bump `PROMPT_VERSION`, run the evals before and after
  (`run-evals.md`), and update `docs/explainers/chat-worker.md`.

## Failure handling
- **`unavailable` on every question**: Aura Free paused (resume it in console.neo4j.io), or a wrong
  `NEO4J_QUERY_URL` / password / `NEO4J_DATABASE` (`DatabaseNotFound`: on Aura Free it is the instance id): `npx wrangler tail` logs the Neo4j error code.
- **`capacity_reached` early in the day**: check usage in the Cloudflare dashboard (Workers AI); lower
  the limits or choose a cheaper model.
- **Bad deploy**: `npx wrangler rollback`.
