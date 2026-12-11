# Handoff – start here in a new conversation

_Last updated 2026-12-11, after commit `70a501c`. Detailed history: `docs/sessions/2026-12-11-session-log.md`._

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
| `services/chat` | **In progress in another session** (not by this one): a Cloudflare Worker (`services/chat/worker`, Workers AI + Vectorize, reads Neo4j over HTTPS) and a Python `chat_index` package. Six of its config files were swept into commit `70a501c` by accident (no secrets); the rest was uncommitted at handoff | `docs/contracts/chat-api.md` (disclaimer already required) |
| `services/web` | Not started | — |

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
0. **Coordinate with the chat work**: another session is building `services/chat` (see table). Check its status before changing `pyproject.toml` or `services/chat`, and stage files by explicit path, never `git add -A`.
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
3. **Chat**: retrieval over the graph + Claude, following model §7 (show legal standing, separate
   source facts from "our analysis", always the disclaimer). Open: retrieval strategy (architecture.md).
4. Web UI.

## Practical notes
- Secrets on GitHub: `RECHTSPRAAK_CONTACT`, `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`,
  `NEO4J_DATABASE`, `AURA_INSTANCEID`, `AURA_INSTANCENAME`. Locally: `.env` (git-ignored).
- Aura: **Free** instance (not the earlier trial). TLS is verified with `certifi`, because macOS's
  CA list lacks Aura's root. Aura Free pauses when idle: resume in console.neo4j.io.
- No system Python: always `uv run …`. `uv sync` to install.
- Commands: `uv run pytest` · `uv run wor-ingest fetch` · `uv run caselaw-ingest update|backfill|reparse`
  · `uv run wor-graph build [--load]`.
