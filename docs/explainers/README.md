# Explainers

A plain-language explanation of every program and Claude skill in this repository: what it is for,
and what it does step by step. Written for someone who wants to understand or check the work
without reading code, such as a works council member, reviewer or new contributor.

Every program or skill ships with an explainer, in the same commit (see `CLAUDE.md`).
Copy `_template.md` to start one.

How it differs from the other docs:
| Doc | Answers |
|---|---|
| Explainer (`docs/explainers/`) | What does it do, step by step, and why? |
| Runbook (`docs/workflows/`) | How do I run, check and fix it? |
| Contract (`docs/contracts/`) | What exactly does it hand to the next part? |

| Explainer | Covers |
|---|---|
| [`wor-ingest.md`](wor-ingest.md) | The program that fetches the WOR from overheid.nl |
| [`caselaw-ingest.md`](caselaw-ingest.md) | The program that collects court rulings about works councils |
| [`wor-graph.md`](wor-graph.md) | The program that builds the knowledge graph and loads it into Neo4j |
| [`chat-index.md`](chat-index.md) | The program that builds the chat's search index (embeddings in Vectorize) |
| [`chat-worker.md`](chat-worker.md) | The service that answers chat questions from the law and rulings, with citations |
| [`web.md`](web.md) | The website for the chat: ask questions, keep conversations, follow-ups, see what's left today |
| [`web-prototype.md`](web-prototype.md) | The first website for the chat (replaced by `web.md`, kept for reference) |
