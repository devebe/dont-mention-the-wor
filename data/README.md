# data/

- `raw/` – **committed.** Sources as published, never edited by hand:
  - `raw/BWBR0002747/` – WOR versions, written by `services/ingest` (`docs/contracts/ingest-to-graph.md`)
  - `raw/rechtspraak/` – XML of relevant rulings, written by `services/caselaw`
- `caselaw/` – **committed.** Extracted ruling records + state, written by `services/caselaw`
  (`docs/contracts/caselaw-to-graph.md`)
- `processed/` – intermediate parsed output (git-ignored)
- `graph/` – built knowledge graph (git-ignored)
