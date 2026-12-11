# ingest

Fetches the WOR (BWBR0002747) from overheid.nl and stores versioned snapshots in `data/raw/`.

- Code: `wor_ingest/` — `sru.py` (find versions), `http.py` (download), `store.py` (validate + write), `cli.py`
- Explainer: `docs/explainers/wor-ingest.md`
- Run: `uv run wor-ingest fetch` (see `docs/workflows/ingest-wor-xml.md`)
- Produces: `docs/contracts/ingest-to-graph.md`
- Tests: `tests/ingest/`, `tests/contracts/test_ingest_to_graph.py`
- Schedule: `.github/workflows/fetch-wor.yml`
