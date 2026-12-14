# CLAUDE.md

Guidance for Claude Code working in this repository.

## Project
A website that lets works council members chat with the Wet op de ondernemingsraden (WOR).
Pipeline: `ingest` → `graph` → `chat` → `web`. Each boundary is defined by a contract in `docs/contracts/`.

## Ground rules
- **Answers must be grounded**: every legal claim cites an article (e.g. "art. 27 lid 1 WOR"). No citation, no claim.
- **Not legal advice, not reviewed**: every chat answer carries a disclaimer that the content is generated from public sources, not reviewed by a legal professional, and must be verified before acting on it (see `docs/domain/relationship-model.md` §7).
- **AI disclosure (EU AI Act art. 50)**: the site always shows the notice under the question box that users are chatting with an AI system, and every answer carries the machine-readable `ai_generated` mark (ADR 0014). Never remove or hide either.
- **Contracts first**: changing data passed between services means updating the contract in `docs/contracts/` *before* the code, and passing the review checklist.
- **Document workflows**: any new recurring process gets a file in `docs/workflows/`.
- **Explain every program and skill**: anything that runs (a program, script, scheduled job or Claude skill) ships with a plain-language explainer in `docs/explainers/` (copy `_template.md`), in the same commit. Keep it current whenever the steps change, and list it in `docs/explainers/README.md`.
- **Record decisions**: significant choices get an ADR in `docs/decisions/`.
- `data/raw/` and `data/caselaw/` are written only by the ingest services (never edit by hand); `data/processed` and `data/graph` are never committed.

## Where to look
- Architecture: `docs/architecture.md`
- Domain terms (Dutch ↔ English): `docs/domain/glossary.md`
- Graph relationships, confidence and legal standing (and who may change them): `docs/domain/relationship-model.md`
- What each program does, step by step: `docs/explainers/`
- How to work: `docs/workflows/`
- Planned slash commands: `docs/claude-commands.md`
- Interfaces between parts: `docs/contracts/`

## Commands
```
uv sync                      # install (uv also installs Python)
uv run pytest                # all tests, incl. contract tests
uv run wor-ingest fetch      # fetch the WOR version in force into data/raw/
uv run caselaw-ingest update # collect new/changed court rulings into data/caselaw/ (also: backfill, reparse)
uv run wor-graph build --load # rebuild the knowledge graph and replace Neo4j contents (needs NEO4J_* in .env)
uv run chat-index push       # refresh the chat's vector index in Vectorize (needs CLOUDFLARE_* in .env)
cd services/chat/worker && npm ci && npm test   # chat Worker tests (TypeScript); deploy: docs/workflows/deploy-chat-worker.md
cd services/web && npm ci && npm test && npm run dev   # the site on localhost:5173; deploy: docs/workflows/deploy-web.md
```
