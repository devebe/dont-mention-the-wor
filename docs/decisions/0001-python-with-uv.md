# 0001 – Python, managed with uv

- Status: accepted
- Date: 2026-12-11

## Context
No language runtime was installed. Later stages need XML parsing, knowledge-graph tooling and the
Anthropic SDK, all of which are mature in Python.

## Decision
Use Python 3.12+ for all backend services, one `pyproject.toml` at the repository root, managed with
`uv` (which also installs Python itself). Keep runtime dependencies few; parse untrusted XML with
`defusedxml`.

## Consequences
- `uv sync` and `uv run` are the only setup and run commands.
- The website frontend may still choose a different stack; that is a separate decision.
