# Handoff – start here in a new conversation

_Last updated 2026-12-13 (real site live with the side panel; conversation titles, chat-api 0.4). Detailed history: `docs/sessions/2026-12-11-session-log.md`, `docs/sessions/2026-12-13-session-log.md`, `docs/sessions/2026-12-14-session-log.md`._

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
| `services/chat` | **Deployed** as Worker `wor-llm-config`: `https://wor-llm-config.raadbijmedezeggenschap.workers.dev/api/chat` (also at `https://orchat.devebe.nl/api/*`; deployed 2026-12-14, version 7f6e7bb9, from `0d3e714`: chat-api 0.6 with the EU AI Act `ai_generated` mark, ADR 0014. **Not yet deployed:** the ADR 0015 rulings change on `main`, which needs `wor-graph build --load` and `chat-index push` first; see `docs/sessions/2026-12-14-session-log.md`). Index holds the 394 law passages only (no rulings yet). Worker `services/chat/worker` (Workers AI + Vectorize + Neo4j over HTTPS) and Python `chat-index`. Decisions: ADR 0007, 0008 (follow-ups by rewriting), 0011 (conversation titles by the chat model) | `docs/explainers/chat-worker.md`, `docs/explainers/chat-index.md`, `docs/workflows/deploy-chat-worker.md`, `docs/contracts/chat-api.md` |
| `services/web` | **Deployed** (2026-12-13, version 9e2630bb): `https://chat.raadbijmedezeggenschap.workers.dev` (Worker `chat`). React + Vite + Base Web in our own theme (Public Sans / IBM Plex Mono, squircle corners, 400ms motion; ADR 0010). Side panel: a floating card fixed top left that grows into a grey aside (full screen on phones), with the conversations (rename/delete), usage meter and a warning dot when questions run low. Conversations live in the browser only. The prototype (`services/web/prototype`) is replaced: same Worker name, never deploy it | `services/web/COMPONENTS.md`, `docs/explainers/web.md`, `docs/workflows/deploy-web.md`, `services/web/requirements.md` |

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
   Since then a backfill commit landed on main (`73f1fb7`, "703 new rulings", 2026-12-12); check
   whether the backfill finished before doing item 0.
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
   Include conversation titles (`src/title.ts`, prompt `title@1`): a first live trial gave usable
   2–6 word titles, some reading like keyword lists ("Werkgever OR advies nieuwe directeur"); a
   more stylistic prompt invented words, so it was reverted. Tune against evals.
4. **Web** (open items, see `services/web/COMPONENTS.md`):
   - An "about / how this works" page: sources, limits, not reviewed by a lawyer, and that
     conversations stay in this browser (that note was removed from the side panel on purpose).
   - Our own colour palette (still Base Web's greys); NL/EN switch for the interface.
   - Delete confirmation is still the browser's `confirm()`; a styled dialog would fit better.
   - Tablet widths (about 768–1000px): the floating side panel card can overlap the start of the
     first answer; consider left padding on the thread.
   - The side panel starts closed on a first visit; the usage meter is inside it (a warning dot on
     ☰ shows when questions run low).
   - Later: a cheap `.nl` domain so site and back end share one address (add it to the chat's
     `ALLOWED_ORIGINS`, redeploy the chat).

## Practical notes
- Secrets on GitHub: `RECHTSPRAAK_CONTACT`, `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`,
  `NEO4J_DATABASE`, `AURA_INSTANCEID`, `AURA_INSTANCENAME`. Locally: `.env` (git-ignored).
- Aura: **Free** instance (not the earlier trial). TLS is verified with `certifi`, because macOS's
  CA list lacks Aura's root. Aura Free pauses when idle: resume in console.neo4j.io.
- No system Python: always `uv run …`. `uv sync` to install. (Calling `python3` opens Apple's
  developer-tools install dialog.)
- No Node on the PATH by default: use nvm's Node 24 (`~/.nvm/versions/node/v24.9.0/bin`) for the
  chat Worker (`npm ci && npm test && npm run typecheck` in `services/chat/worker`) and the site
  (`npm ci && npm test && npm run dev` in `services/web`; deploy: `npm run deploy`).
- Cloudflare: wrangler is logged in on this Mac; account subdomain `raadbijmedezeggenschap.workers.dev`.
  Workers: `wor-llm-config` (chat back end, `services/chat/worker`), `chat` (site, `services/web`;
  never deploy `services/web/prototype`, it has the same name). The Vectorize index is still called `wor-chat`.
  On Aura Free the Neo4j database name is the instance id (Worker secret `NEO4J_DATABASE`).
- Visual checks of the site were done with headless Chrome driven over the DevTools protocol (a
  small Node script, not in the repo): it can set localStorage, click, measure element positions
  and take screenshots. Plain `--screenshot` at phone width renders wider than 390px.
- git warns "too many unreachable loose objects" and that `.git/gc.log` blocks automatic cleanup;
  harmless; fix with `git prune` and deleting `.git/gc.log` when convenient.
- Commands: `uv run pytest` · `uv run wor-ingest fetch` · `uv run caselaw-ingest update|backfill|reparse`
  · `uv run wor-graph build [--load]` · `uv run chat-index build|push`.
