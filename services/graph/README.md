# graph

Builds the knowledge graph from the WOR and the collected rulings, and loads it into Neo4j.

- Explainer: `docs/explainers/wor-graph.md` · Runbook: `docs/workflows/build-knowledge-graph.md`
- Rules: `docs/domain/relationship-model.md`; machine-readable: `vocabulary.toml`
- Code: `wor_graph/`: `graph.py` (validating graph), `law.py`, `rulings.py`, `build.py`,
  `neo4j_load.py`, `cli.py`
- Consumes: `docs/contracts/ingest-to-graph.md`, `docs/contracts/caselaw-to-graph.md`
- Produces: `docs/contracts/graph-to-chat.md`
- Tests: `tests/graph/`
- Schedule: `.github/workflows/build-graph.yml`; decision record `docs/decisions/0006`

```
uv run wor-graph build --load
```
