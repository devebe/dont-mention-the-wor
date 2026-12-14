# Explainer: wor-graph (the knowledge graph builder)

_Turns the WOR and the collected court rulings into one connected graph in Neo4j, so the chat can
follow links: from an article to what it refers to, to the rulings that cite it, to how a case
ended at a higher court._

## Why it exists
A question such as "can our works council block a new shift schedule?" touches several places at
once: art. 27 lid 1 onder b (consent), lid 4 (substitute consent from the kantonrechter), art. 36
(disputes), and the rulings that applied them. Stored as a graph, those links can be followed in one
step instead of being searched for each time.

This first version contains **layer A**: facts read directly from the sources, plus two fact types
derived by tested text patterns (parties and article citations). It contains no interpretation yet.

## At a glance
- **Runs:** on GitHub whenever the law, the rulings, or the builder change, and after every
  successful weekly rulings job; or by hand: `uv run wor-graph build --load`.
- **Reads:** the current WOR version (`data/raw/BWBR0002747/`), the rulings
  (`data/caselaw/rulings.jsonl`) and their XML (`data/raw/rechtspraak/`).
- **Produces:** `data/graph/` (nodes, relationships, report) and the same graph in Neo4j.
- **Rules:** `docs/domain/relationship-model.md`; its machine-readable form `services/graph/vocabulary.toml`.
- **Code:** `services/graph/wor_graph/`.

```mermaid
flowchart LR
  A[WOR XML] --> B[1. Law structure,<br>references, definitions]
  C[Rulings + XML] --> D[2. Rulings, passages of<br>the full text, courts,<br>parties, citations,<br>instance links]
  B --> E{3. Fits the<br>relationship model?}
  D --> E
  E -- no --> X[Stop: build fails]
  E -- yes --> F[4. Write files<br>+ report]
  F --> G[5. Replace contents<br>of Neo4j, verify counts]
```

## Step by step

### 1. The law
From the current WOR version it creates a node for the law, each chapter, article, paragraph
(*lid*) and list item (*onderdeel*, e.g. art. 27 lid 1 onder b), each with its text, connected by
`CONTAINS`. Repealed articles stay in, marked `repealed`, without the leftover bookkeeping text.

It then adds the law's own links:
- **cross-references** the publisher has tagged in the XML (`REFERS_TO`, e.g. art. 1 lid 1 onder f
  → art. 37), with the quoted text ("artikelen 37");
- **references to other laws** (`REFERS_TO_LAW`, e.g. the Burgerlijk Wetboek, art. 690);
- **definitions** from art. 1 (`DEFINES`: *ondernemer*, *onderneming*, *bestuurder*, …).

A reference it cannot place (one today: art. 51 naming the law itself) is listed in the report,
not guessed.

### 2. The rulings
For each collected ruling:
- the ruling itself, with its details, and the **court** (`DECIDED_BY`). `cites_wor` says whether
  its text cites a WOR article: true for about 200 of the 703, false for rulings that mention the
  works council only in passing;
- its **full text in passages** (`HAS_PASSAGE`, ADR 0015). The court's published text is split by
  section ("De feiten", "De beoordeling", "De beslissing", …) into passages of about 1,500
  characters, never across a section, each keeping the court's paragraph numbers (*r.o.* 3.4) and
  the kind of section: facts, proceedings, what the parties argued, the court's reasoning, the
  decision, or other. The header with the parties, footnotes and images are left out. A paragraph
  longer than 3,000 characters is cut at sentence ends. About 19,000 passages today;
- **article citations per passage** (`CITES_PROVISION` from the passage), so it is known *where* in
  a ruling an article is discussed;
- the **parties** with their role (`PARTY_TO`), as worked out by the rulings collector, including
  its confidence. Low confidence makes the relationship `unreviewed`;
- **article citations** (`CITES_PROVISION`), each with the quoted citation as evidence, e.g.
  "art. 25 lid 1, aanhef en onder g, Wet op de ondernemingsraden";
- **rulings it mentions** by ECLI (`CITES_RULING`);
- from the court's own metadata: the **same case at another court** (`LATER_INSTANCE_OF`) with the
  outcome, e.g. "(Gedeeltelijke) vernietiging en zelf afgedaan", and the **Advocate-General's
  opinion** (`HAS_AG_OPINION`) with whether the court followed it (*conform*) or not (*contrair*).

A ruling that is mentioned but not in our collection becomes a placeholder (`stub`) with its link,
so these connections are kept.

### 3. Check everything against the model
Every node and relationship is checked against the vocabulary: the type must exist and be
implemented, both ends must be the right kind of node, the layer must be allowed, and every
relationship must carry its method and evidence. One violation stops the build. A test also checks
that the vocabulary and the model document list exactly the same relationship types.

### 4. Write the files
`data/graph/nodes.jsonl` and `edges.jsonl` in a fixed order, and `report.json` with counts per type,
layer and review state, plus anything unresolved.

### 5. Load into Neo4j
It **replaces** the database's contents with the new graph (in batches, which Aura Free needs),
records which build is loaded (`GraphBuild` node), and checks that the counts in Neo4j equal the
counts in the files.

## What it deliberately does not do
- No interpretation: no topics, legal questions or holdings yet (layer C).
- No deadlines, duties or rights extracted from the law yet (layer B).
- No links to older versions of the law yet, so it cannot yet say a ruling applied older wording.

## When something goes wrong
See `docs/workflows/build-knowledge-graph.md`. In short: a model violation stops the build before
Neo4j is touched; a failed load leaves Neo4j partly filled until the next successful run.

## Terms
| Term | Meaning |
|---|---|
| Node / relationship | A thing (article, ruling) / a connection between two things |
| Layer | How a relationship was made: from the source, by a tested pattern, by a model, by a person |
| Stub | A ruling known only because another ruling mentions it |
| Passage | A piece of a ruling's full text, within one section, about 1,500 characters |
| r.o. | *Rechtsoverweging*: the court's numbered paragraph, e.g. r.o. 3.4 |
| Neo4j / Aura | The graph database / Neo4j's hosted service (free tier) |
| Cypher | Neo4j's query language |

## Keep this up to date
Update this file in the same commit as any change to the steps above.
