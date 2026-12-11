# chat

Retrieves relevant graph context and generates cited answers. Consumes graph-to-chat, produces chat-api.

| Part | What | Explainer | Runbook |
|---|---|---|---|
| `worker/` | Cloudflare Worker serving `POST /api/chat`: limits, vector search, graph expansion, Workers AI answer, citation check | `docs/explainers/chat-worker.md` | `docs/workflows/deploy-chat-worker.md` |
| `chat_index/` | `uv run chat-index`: embeds graph nodes into Vectorize | `docs/explainers/chat-index.md` | `docs/workflows/update-chat-index.md` |

Decision: `docs/decisions/0007-chat-on-workers-ai-hybrid-retrieval.md`. Contracts: `docs/contracts/`.
