# 0006 – Neo4j (Aura Free) as the graph store, rebuilt on every change

- Status: accepted
- Date: 2026-12-11

## Context
The knowledge graph links the WOR and court rulings; the chat and people need to query it. Options
were plain files in memory, RDF, or a graph database. The graph is small (hundreds of law nodes,
one node per ruling).

## Decision
- Neo4j, hosted on **AuraDB Free** (permanent free tier; 200k nodes / 400k relationships). Not a
  Professional trial, which is paid after 14 days.
- The builder writes the graph to files first (`data/graph/`), then **replaces** Neo4j's contents.
  The graph is always fully derived from `data/raw`, `data/caselaw` and (later) reviews; nothing is
  edited in Neo4j directly.
- The connection uses `certifi`'s CA list, because the macOS system list lacked the root CA of
  Aura's certificate.

## Consequences
- No server to maintain, and the Neo4j browser for exploring.
- Aura Free has no uptime guarantee and pauses when idle; the build reports this clearly.
- A full reload briefly empties the database; acceptable at this size (seconds).
- If Aura stops fitting, the same files can be loaded into Neo4j Community Edition elsewhere.
