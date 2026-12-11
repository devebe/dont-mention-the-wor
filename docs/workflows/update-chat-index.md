# Workflow: update-chat-index

_Refresh the chat's vector index (Cloudflare Vectorize) after a graph rebuild._

- Owner: _(fill in)_
- Trigger: by hand, after `wor-graph build` produced new or changed nodes (new rulings, a new
  version of the law). Not scheduled yet.
- Inputs: `data/graph/nodes.jsonl`; `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` (and optionally
  `VECTORIZE_INDEX`, default `wor-chat`) in the environment or `.env`
- Outputs: vectors in Vectorize; `data/processed/chat-index/manifest.json` (local, not committed)

What each step does and why: `docs/explainers/chat-index.md`.

## Steps
```
uv run wor-graph build             # data/graph/ (add --load to also refresh Neo4j)
uv run chat-index build            # optional: inspect data/processed/chat-index/passages.jsonl
uv run chat-index push --dry-run   # how many to embed / delete
uv run chat-index push
```
Embedding uses the same daily Workers AI allocation as the chat. A full index (about 400 law
passages plus the rulings) is a small share of it; still, run large pushes when the site is quiet.

## First-time setup
1. Create a Cloudflare API token with **Workers AI: Read** and **Vectorize: Edit**; put it and the
   account id in `.env`.
2. Create the index once, for bge-m3's 1024 dimensions:
   `cd services/chat/worker && npx wrangler vectorize create wor-chat --dimensions 1024 --metric cosine`
3. `uv run chat-index push`.

## Changing the embedding model
1. Change `MODEL` in `services/chat/chat_index/cli.py` **and** `EMBEDDING_MODEL` in
   `services/chat/worker/wrangler.jsonc` (they must match).
2. Create a new index with that model's dimensions, point `wrangler.jsonc` and `VECTORIZE_INDEX`
   at it, `uv run chat-index push --all`, deploy the Worker (`deploy-chat-worker.md`), then delete
   the old index.

## Verification
- The log ends with `done: N passages, embedded X, deleted Y` and no errors.
- `npx wrangler vectorize info wor-chat` shows a vector count close to N (Vectorize applies changes
  within seconds to a minute).
- Ask the chat a question you know the answer to (e.g. "Wanneer heeft de OR instemmingsrecht?"):
  the sources should include art. 27 WOR.

## Failure handling
- **Interrupted**: run `push` again; the manifest is saved after every batch.
- **Dimension errors**: see "Changing the embedding model".
- **Lost manifest** (other machine): `push` re-embeds everything; vectors of removed nodes remain,
  which the chat ignores. Recreate the index for a clean state.
- **`4006` / allocation errors**: the free daily allocation is used up; continue after 00:00 UTC.
