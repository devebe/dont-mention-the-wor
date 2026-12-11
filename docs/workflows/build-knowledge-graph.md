# Workflow: build-knowledge-graph

_Rebuild the knowledge graph from the sources and load it into Neo4j._

- Owner: _(fill in)_
- Trigger: `.github/workflows/build-graph.yml`: on pushes to `main` that change `data/raw`,
  `data/caselaw`, the graph builder or dependencies; after each successful *Weekly caselaw* run;
  manually (*Actions → Build graph → Run workflow*); or locally.
- Inputs: `data/raw/BWBR0002747/`, `data/caselaw/`, `data/raw/rechtspraak/`; secrets `NEO4J_*`
- Outputs: Neo4j contents (replaced), `data/graph/` (not committed), the report as a workflow artifact

What each step does and why: `docs/explainers/wor-graph.md`.

## Running locally
```
uv run wor-graph build          # files only, no database
uv run wor-graph build --load   # build and replace Neo4j's contents
uv run wor-graph load           # load the last build
```
Connection details come from environment variables or `.env` (Aura's credentials file format).

## Looking at the graph
Open the instance in console.neo4j.io → *Query*. Examples:
```
// what art. 27 consists of and refers to
MATCH p = (:Article {number:'27'})-[:CONTAINS*1..2]->() RETURN p
// rulings citing art. 27, with their court
MATCH (r:Ruling)-[:CITES_PROVISION]->(:Article {number:'27'}), (r)-[:DECIDED_BY]->(c) RETURN r.ecli, c.name, r.summary
// how cases ended at a higher court
MATCH (later)-[i:LATER_INSTANCE_OF]->(earlier) RETURN later.ecli, i.outcome, earlier.ecli
```

## Verification
- The build log lists node and relationship counts; the load ends with
  `loaded into Neo4j: N nodes, M relationships`, and the load itself verifies these against the files.
- `MATCH (b:GraphBuild) RETURN b` shows which law version and model version are loaded.

## Failure handling
- **"does not fit the relationship model"**: new data or code produced something the vocabulary
  does not allow. Fix the code, or extend the model (document + `vocabulary.toml` together, via
  `contract-change.md`).
- **"cannot reach Neo4j"**: an Aura Free instance pauses when unused; resume it in
  console.neo4j.io and re-run.
- **"rejected the username/password"**: credentials changed; update the `NEO4J_*` secrets and `.env`.
- **Certificate errors**: the loader verifies Aura with `certifi`'s CA list; run `uv sync` to update it.
