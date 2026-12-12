# Handoff – start here in a new conversation

_Last updated 2026-12-12 (chat deployed, follow-ups, web front end decided). Detailed history: `docs/sessions/2026-12-11-session-log.md`._

**Prompt to start a new session:**
> Read `CLAUDE.md` and `docs/sessions/HANDOFF.md`, then check the open items below before we continue.

## What the project is
A website where works council members can chat with the Wet op de ondernemingsraden (WOR), grounded
in the law and in Dutch case law. Pipeline: **ingest (law) + caselaw → graph (Neo4j) → chat → web**.
Repo: `github.com/devebe/dont-mention-the-wor` (public). Python 3.12 via `uv`.

## State of each part
| Part | Status | Entry points |
|---|---|---|
| `services/ingest` (`wor-ingest`) | Working. Monthly on GitHub; a change to the law opens a PR | `docs/explainers/wor-ingest.md`, `.github/workflows/fetch-wor.yml` |
| `services/caselaw` (`caselaw-ingest`) | Working. Weekly (Mon 05:17 UTC), commits to main. **Backfill from 2015 was running** | `docs/explainers/caselaw-ingest.md`, `.github/workflows/weekly-scrape.yml` |
| `services/graph` (`wor-graph`) | Layer A built and loaded into Aura. Rebuilds on data changes and after the weekly caselaw job | `docs/explainers/wor-graph.md`, `.github/workflows/build-graph.yml` |
| `services/chat` | **Deployed** as Worker `wor-llm-config`: `https://wor-llm-config.raadbijmedezeggenschap.workers.dev/api/chat` (chat-api 0.2, with follow-ups). Index holds the 394 law passages only (no rulings yet). Worker `services/chat/worker` (Workers AI + Vectorize + Neo4j over HTTPS) and Python `chat-index`. Decisions: ADR 0007, 0008 (follow-ups by rewriting) | `docs/explainers/chat-worker.md`, `docs/explainers/chat-index.md`, `docs/workflows/deploy-chat-worker.md`, `docs/contracts/chat-api.md` |
| `services/web` | **Prototype deployed**: `https://chat.raadbijmedezeggenschap.workers.dev` (Worker `chat`) (React + Base Web, Fira Sans / IBM Plex Mono; ADR 0010). Real site not built yet; components distilled | `services/web/prototype/COMPONENTS.md`, `services/web/requirements.md`, `docs/explainers/web-prototype.md` |

## Rules to keep (also in `CLAUDE.md`)
- Every program/skill gets a plain-language **explainer** in `docs/explainers/` in the same commit.
- **Contracts first** (`docs/contracts/`), **ADRs** for significant decisions, **runbooks** in `docs/workflows/`.
- The graph only accepts what `services/graph/vocabulary.toml` allows; it must stay equal to
  `docs/domain/relationship-model.md` (a test enforces this). Change both via the governance rules (§8).
- Every chat answer carries the **"not reviewed by a legal professional, verify before acting"**
  disclaimer; there is no legal reviewer.
- Docs and code in **English**.
- Working style: the user approves each commit and push; explain options concretely (cost, what it
  looks like) before asking for a choice.

## Open items to check first
0. **Add the rulings to the chat** once the backfill (item 1) has committed: `git pull`,
   `uv run wor-graph build`, `uv run chat-index push` (only new passages are embedded; the local
   manifest is in `data/processed/chat-index/`). Needs `CLOUDFLARE_ACCOUNT_ID` +
   `CLOUDFLARE_API_TOKEN` in `.env` (token: Workers AI Read, Vectorize Edit), or the temporary token
   from `npx wrangler auth token` (expires after about an hour). Keep staging files by explicit path,
   never `git add -A`.
0b. **Chat quality, seen in live tests**: a long Dutch answer was cut off at `MAX_ANSWER_TOKENS`
   (700); an English question ("say in new working-hours rosters?") found nothing above `MIN_SCORE`
   0.45. Tune both against evals, not by guessing.
1. **Backfill**: GitHub run `48877792297` (*Weekly caselaw*, `backfill_since=2015-01-01`,
   300-minute budget). Check `gh run view 48877792297`. If its commit says "not finished", start it
   again with the same date. Its success should trigger *Build graph* (via `workflow_run`); verify
   Aura then holds law + rulings.
2. Look at the backfilled data: how many rulings; how many match only weak terms such as
   *medezeggenschap*; party-extraction quality (`parties_confidence: low`).
3. GitHub may switch off the monthly WOR schedule after 60 quiet days (weekly caselaw commits
   should prevent that).

## Next steps (agreed direction)
1. **Layer B** (pattern-derived, testable): deadlines in the law, actors (*moet* / *kan*), outcome
   of rulings, articles cited together, links to older law versions (`DECIDED_UNDER`, needs
   `wor-ingest fetch --all`).
2. **Layer C** (LLM interpretation, unreviewed): Topics and narrow LegalQuestions, Holdings with
   pinpoint + quote, `POSSIBLY_CONFLICTS`, question statuses per the thresholds in the model (§5).
3. **Chat**: write evals (`docs/workflows/run-evals.md`, `evals/` is still empty), including
   follow-up cases, to measure whether claims are cited and correct; tune `MIN_SCORE`/`TOP_K`/prompt
   against them. Open: scheduling the index refresh (now by hand).
4. **Web**: workers.dev for now (a cheap `.nl` domain later lets site and back end share one
   address); then build the
   real site from `services/web/prototype/COMPONENTS.md`, add its address to the chat's
   `ALLOWED_ORIGINS` and redeploy the chat.

## Practical notes
- Secrets on GitHub: `RECHTSPRAAK_CONTACT`, `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`,
  `NEO4J_DATABASE`, `AURA_INSTANCEID`, `AURA_INSTANCENAME`. Locally: `.env` (git-ignored).
- Aura: **Free** instance (not the earlier trial). TLS is verified with `certifi`, because macOS's
  CA list lacks Aura's root. Aura Free pauses when idle: resume in console.neo4j.io.
- No system Python: always `uv run …`. `uv sync` to install. (Calling `python3` opens Apple's
  developer-tools install dialog.)
- No Node on the PATH by default: use nvm's Node 24 (`~/.nvm/versions/node/v24.9.0/bin`) for the
  Worker (`npm ci && npm test && npm run typecheck` in `services/chat/worker`).
- Cloudflare: wrangler is logged in on this Mac; account subdomain `raadbijmedezeggenschap.workers.dev`.
  Workers: `wor-llm-config` (chat back end, `services/chat/worker`), `chat` (site,
  `services/web/prototype`). The Vectorize index is still called `wor-chat`.
  On Aura Free the Neo4j database name is the instance id (Worker secret `NEO4J_DATABASE`).
- Commands: `uv run pytest` · `uv run wor-ingest fetch` · `uv run caselaw-ingest update|backfill|reparse`
  · `uv run wor-graph build [--load]` · `uv run chat-index build|push`.
