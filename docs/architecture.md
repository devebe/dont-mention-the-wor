# Architecture

```
 wetten.overheid.nl (BWB XML)        data.rechtspraak.nl (rulings)
          │  monthly fetch                    │  weekly collect
          ▼                                   ▼
   services/ingest                      services/caselaw
   → data/raw/BWBR0002747/             → data/caselaw/, data/raw/rechtspraak/
          │ (contract: ingest-to-graph)       │ (contract: caselaw-to-graph)
          └───────────────┬───────────────────┘
                          ▼
                   services/graph  ──► data/graph/      (contract: graph-to-chat)
                          │
                          ▼
                   services/chat   ──► answers + citations (contract: chat-api)
                          │
                          ▼
                   services/web
```

## Decided
- Graph store: Neo4j on Aura Free, fully rebuilt from files (decision 0006); relationships per `docs/domain/relationship-model.md` (decision 0005).

## Open questions
- Retrieval strategy (graph traversal, vector search, or hybrid)
- Hosting and scheduler
Record answers as ADRs in `docs/decisions/`.
