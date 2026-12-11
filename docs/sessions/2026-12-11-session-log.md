# Session log – 2026-12-11

First working session with Claude Code. Built the repo from nothing to: WOR ingest, court-rulings
collector, relationship model, and knowledge graph layer A in Neo4j.

## Timeline

| # | What | Outcome / commit |
|---|---|---|
| 1 | Folder scaffold (services ingest/graph/chat/web, docs: workflows, contracts, decisions, domain), `CLAUDE.md` | `01ef215` |
| 2 | Moved `.claude/commands/README.md` → `docs/claude-commands.md` (it showed up as a `/README` slash command) | `970f638` |
| 3 | Verified the WOR source: SRU search (`zoekservice.overheid.nl`) + BWB repository XML; BWB id `BWBR0002747`; current version `2023-02-18_0`. SRU returns 406 unless `Accept: application/xml` | documented in `docs/domain/sources.md` |
| 4 | Language: **Python via uv** (no Python on the Mac; uv via Homebrew). Scheduler: **GitHub Actions** (ADR 0001, 0002) | — |
| 5 | `wor-ingest` + daily workflow opening a PR on change; snapshots committed in `data/raw/` | `af622cc` |
| 6 | Pushed to GitHub; enabled "Actions may create PRs"; first Fetch WOR run: no changes | — |
| 7 | Fetch frequency changed to **monthly** (1st, 05:17 UTC) (ADR 0003). Noted: public repos' schedules pause after 60 days inactivity | `3297257` |
| 8 | Rule: **every program/skill ships with a plain-language explainer** in `docs/explainers/` (template, `CLAUDE.md`, PR template) | `9df1660` |
| 9 | Court rulings: user's own prompt (Dutch). Explored the Rechtspraak Open Data API first (docs PDF v1.15 + live calls), proposed design, got approval with changes: English README; filter on *ondernemingsraad*-type terms, not "OR"/"WOR"; **Hoge Raad/PHR must explicitly name the WOR**; push directly (ADR 0004); fail without writing; contact email in a **secret** `RECHTSPRAAK_CONTACT` | `3ad346a` |
| 10 | Live test March 2024: 104 rulings checked, 9 relevant; fixed 4 party-extraction bugs with regression tests | — |
| 11 | Backfill from 2015-01-01 started on GitHub (run 48877792297), still running at end of session | — |
| 12 | Graph store discussion: Neo4j pricing (Community = free/GPL; Aura Free = free tier; Aura Professional = paid after 14-day trial). User chose **Neo4j** | — |
| 13 | Brainstormed connections: layer A (source facts), B (patterns), C (LLM interpretation) | — |
| 14 | **Relationship model** (`docs/domain/relationship-model.md`, ADR 0005): extraction confidence ≠ legal standing; interpretation as Topic → LegalQuestion ← Holding; ambiguity first-class (`POSSIBLY_CONFLICTS` is a to-do; statuses settled/prevailing/contested/unclear/superseded/open); governance | `688a28e` |
| 15 | Decisions: no legal reviewer yet → **disclaimer on every answer**, statuses shown as *proposed*; thresholds **1 Hoge Raad holding = settled, >3 consistent holdings elsewhere = prevailing**; AG opinions = weaker `Opinion` (context only); **two levels** (wide Topic for navigation, narrow LegalQuestion for comparison) | in `688a28e` |
| 16 | Aura: first instance was a Professional trial; switched to **AuraDB Free** (instance `a01da198`). Secrets `NEO4J_*` set by the user (`gh secret set -f`), `.env` locally | — |
| 17 | Connection failed with "self-signed certificate in chain": not interception; macOS `/etc/ssl/cert.pem` lacks the SSL.com 2022 root. Fixed by verifying with `certifi`. (An earlier "host does not resolve" was a bug in my own check) | — |
| 18 | **Graph layer A** built and loaded; vocabulary enforced; model bumped to 1.1 (`HAS_AG_OPINION`); Build graph workflow; first GitHub build OK (law only: 420 nodes, 559 relationships) | `70a501c` |

## Decision records
0001 Python + uv · 0002 GitHub Actions + PR review for the law · 0003 monthly WOR fetch ·
0004 case law commits directly · 0005 interpretation as reviewed claims · 0006 Neo4j Aura Free, full rebuild.

## Incident
Commit `70a501c` used `git add -A` and so also committed six configuration files of a chat worker
(`services/chat/worker/`: package.json, package-lock.json, tsconfig.json, vitest.config.ts,
wrangler.jsonc, .dev.vars.example) that another session was creating at the same time. Checked: no
secrets (only placeholders). Left in place so as not to disturb that work. Lesson: stage by explicit
path when others may be working in the repo.
