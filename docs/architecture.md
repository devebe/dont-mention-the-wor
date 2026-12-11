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

## Open questions
- Graph store (embedded vs. graph database)
- Retrieval strategy (graph traversal, vector search, or hybrid)
- Hosting and scheduler
Record answers as ADRs in `docs/decisions/`.
