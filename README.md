# dont-mention-the-wor

Chat with the **Wet op de ondernemingsraden (WOR)** to support works council (OR) work.

## What it does
1. **Ingest** – periodically fetches the official WOR XML (BWB) and stores versioned snapshots.
2. **Graph** – turns the XML into a knowledge graph (articles, chapters, rights, actors, cross-references).
3. **Chat** – answers questions grounded in the graph, always citing articles.
4. **Web** – the user-facing site.

## Layout
| Path | Purpose |
|---|---|
| `CLAUDE.md` | Working agreement for Claude Code in this repo |
| `docs/` | Architecture, decisions, explainers, workflows, contracts, domain glossary |
| `services/ingest` | Fetch + version the WOR XML |
| `services/caselaw` | Collect court rulings about works councils |
| `services/graph` | Law + rulings → knowledge graph in Neo4j |
| `services/chat` | Retrieval + LLM answering |
| `services/web` | Frontend |
| `data/` | Raw snapshots (committed) and build output (ignored) |
| `evals/` | Golden questions to measure answer quality |
| `tests/` | Automated tests, incl. contract tests |
| `infra/` | Scheduling and deployment |
| `scripts/` | One-off and dev helper scripts |

## Status
- **ingest**: working. Fetches the WOR monthly via GitHub Actions; see `docs/workflows/ingest-wor-xml.md`.
- **caselaw**: working. Collects court rulings weekly via GitHub Actions; see `docs/explainers/caselaw-ingest.md`. History not yet backfilled.
- **graph**: layer A (facts from the sources) built and loaded into Neo4j; see `docs/explainers/wor-graph.md`.
- **chat**: Cloudflare Worker `wor-llm-config` (Workers AI + Vectorize + Neo4j), deployed at `https://wor-llm-config.raadbijmedezeggenschap.workers.dev/api/chat`; see `docs/explainers/chat-worker.md` and `docs/workflows/deploy-chat-worker.md`.
- **web**: prototype (React + Base Web) deployed at https://chat.raadbijmedezeggenschap.workers.dev; see `docs/explainers/web-prototype.md`.

## Getting started
```
brew install uv
uv sync
uv run pytest
uv run wor-ingest fetch
uv run caselaw-ingest update
uv run wor-graph build --load   # needs NEO4J_* in .env
```
