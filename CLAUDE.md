# CLAUDE.md

Guidance for Claude Code working in this repository.

## Project
A website that lets works council members chat with the Wet op de ondernemingsraden (WOR).
Pipeline: `ingest` → `graph` → `chat` → `web`. Each boundary is defined by a contract in `docs/contracts/`.

## Ground rules
- **Answers must be grounded**: every legal claim cites an article (e.g. "art. 27 lid 1 WOR"). No citation, no claim.
- **Not legal advice**: the UI and the chat must say so.
- **Contracts first**: changing data passed between services means updating the contract in `docs/contracts/` *before* the code, and passing the review checklist.
- **Document workflows**: any new recurring process gets a file in `docs/workflows/`.
- **Record decisions**: significant choices get an ADR in `docs/decisions/`.
- Never commit anything in `data/` except `.gitkeep`.

## Where to look
- Architecture: `docs/architecture.md`
- Domain terms (Dutch ↔ English): `docs/domain/glossary.md`
- How to work: `docs/workflows/`
- Planned slash commands: `docs/claude-commands.md`
- Interfaces between parts: `docs/contracts/`

## Commands
_To be added once code exists (install, test, run, eval)._
