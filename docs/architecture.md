# Architecture

```
 wetten.overheid.nl (BWB XML)
          │  scheduled fetch
          ▼
   services/ingest ──► data/raw/<date>/        (contract: ingest-to-graph)
          │
          ▼
   services/graph  ──► data/graph/             (contract: graph-to-chat)
          │
          ▼
   services/chat   ──► answers + citations     (contract: chat-api)
          │
          ▼
   services/web
```

## Open questions
- Graph store (embedded vs. graph database)
- Retrieval strategy (graph traversal, vector search, or hybrid)
- Hosting and scheduler
Record answers as ADRs in `docs/decisions/`.
