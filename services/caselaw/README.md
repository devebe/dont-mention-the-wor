# caselaw

Collects Dutch court rulings about works councils from the Rechtspraak Open Data API, weekly.

- Explainer (what it does, step by step, and its limitations): `docs/explainers/caselaw-ingest.md`
- Runbook (running, backfill, failures): `docs/workflows/ingest-caselaw.md`
- Settings: `config.toml` (courts, legal areas, filter terms, request rate)
- Code: `caselaw_ingest/`: `api.py` (search + download), `http.py` (rate limit, retries),
  `parse.py` (ruling XML), `extract.py` (relevance, parties, WOR articles), `store.py` (files),
  `cli.py`
- Produces: `docs/contracts/caselaw-to-graph.md`
- Tests: `tests/caselaw/` (real rulings as fixtures, no network), `tests/contracts/test_caselaw_to_graph.py`
- Schedule: `.github/workflows/weekly-scrape.yml`; decision record `docs/decisions/0004`

```
uv run caselaw-ingest update
uv run caselaw-ingest backfill --since 2015-01-01
uv run caselaw-ingest reparse
```
