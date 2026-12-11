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
                   (Cloudflare Worker: Workers AI + Vectorize, reads Neo4j)
                          │
                          ▼
                   services/web
```

## Decided
- Graph store: Neo4j on Aura Free, fully rebuilt from files (decision 0006); relationships per `docs/domain/relationship-model.md` (decision 0005).
- Chat: a Cloudflare Worker with an open model on Workers AI; hybrid retrieval: vector search
  (Vectorize, multilingual bge-m3) plus graph expansion in Neo4j; per-visitor and daily limits
  (decision 0007).

## Open questions
- Hosting of the web frontend
- Scheduling of the chat index refresh (now by hand)
Record answers as ADRs in `docs/decisions/`.
