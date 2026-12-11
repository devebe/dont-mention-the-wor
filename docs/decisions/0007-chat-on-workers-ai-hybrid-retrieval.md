# 0007 – Chat on Cloudflare Workers AI, with hybrid retrieval (Vectorize + Neo4j)

- Status: accepted
- Date: 2026-12-11

## Context
The chat must answer works council questions, in Dutch or English, only from the WOR and the
collected rulings, citing what it used (`CLAUDE.md`, relationship model §7). It should run at no or
very low cost, and the model must never be called from the browser (that would expose credentials
and the quota). The graph lives in Neo4j Aura Free (decision 0006). This settles two open questions
in `docs/architecture.md`: retrieval strategy and hosting of the chat.

## Decision
- **Hosting:** one Cloudflare Worker (`services/chat/worker`, TypeScript) serves `POST /api/chat`
  (contract `chat-api`). The web calls only this Worker.
- **Model:** an open model on Workers AI, set in `wrangler.jsonc` (`CHAT_MODEL`). Default:
  `@cf/mistralai/mistral-small-3.1-24b-instruct`: multilingual (Dutch is a strong language for it),
  long context, and cheaper per answer than the 70B Llama. Temperature 0.1.
- **Retrieval, hybrid:**
  1. *Vector search* in Cloudflare Vectorize with the multilingual embedding model
     `@cf/baai/bge-m3`, so a question in English finds Dutch law text. One vector per text-bearing
     graph node (article, lid, onderdeel, term, ruling summary, later interpretation nodes), keyed
     by the node's stable `id`. Built by `chat-index` from `data/graph/nodes.jsonl`.
  2. *Graph expansion* in Neo4j: for each hit, its neighbours over the relationships the model
     defines (the article a lid belongs to, referenced articles, rulings citing it, and later
     holdings and legal questions), never over `rejected` relationships. The Worker uses Neo4j's
     HTTPS Query API with fixed, parameterised read statements; no second copy of the graph.
- **Grounding:** the model gets numbered sources (`[S1]`, …) labelled with what kind of source
  each is (law text, ruling, "our analysis, not reviewed", Advocate-General) and must cite them. The
  Worker then removes references the model invented, lists only cited sources, and replaces an
  answer without any valid citation by a fixed "can't answer from the sources" text. A question
  with no search hit above a minimum score never reaches the model.
- **Rate limits** to protect the free allocation (10,000 neurons a day): per visitor 4 questions a
  minute (rate limiting binding) and 20 a day (Durable Object counter), plus 60 a day for the whole
  site. A visitor is a salted hash of the IP address, deleted at the end of the day.

## Consequences
- Free at current scale. One answer costs very roughly 100–150 neurons (about 3,000 tokens in,
  400 out), so the site total of 60 a day stays under the free allocation with margin for
  embeddings. Raising it needs the Workers paid plan or a cheaper model.
- Answers depend on Aura Free being awake. When it is paused, the chat answers `503 unavailable`.
- Aura Free has a single database user, so the Worker holds credentials that could write. Only
  fixed read statements are ever sent; on a paid tier, give the Worker a read-only user.
- Citations are checked mechanically (at least one valid source per answer, no invented ones), not
  per sentence. Whether every claim is cited and correct is measured by the evals
  (`docs/workflows/run-evals.md`), which do not exist yet.
- Swapping the model or embedding model is a config change. A new embedding model needs a new
  Vectorize index (dimensions) and `chat-index push --all`.
- The handoff notes mentioned Claude as the chat model. This decision chooses an open model on
  Workers AI instead, for cost and to keep everything on one platform.
