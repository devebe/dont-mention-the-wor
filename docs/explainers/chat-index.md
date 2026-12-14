# Explainer: chat-index (the chat's search index)

_Turns the texts in the knowledge graph into embeddings and stores them in Cloudflare Vectorize, so
the chat can find the right article or ruling for a question in any wording or language._

## Why it exists
The chat finds sources by meaning, not by exact words: "new rosters" should find
"arbeids- en rusttijdenregeling". For that, every text the chat may cite needs an *embedding*,
made with the same model the chat uses for the question. This program makes them and keeps the
index in step with the graph.

## At a glance
- **Runs:** by hand after the graph has been rebuilt: `uv run chat-index push`
  (`docs/workflows/update-chat-index.md`). `uv run chat-index build` only shows what would be indexed.
- **Reads:** `data/graph/nodes.jsonl` (built by `wor-graph`), and `CLOUDFLARE_ACCOUNT_ID` /
  `CLOUDFLARE_API_TOKEN` from the environment or `.env`.
- **Produces:** vectors in the Vectorize index `wor-chat`; locally
  `data/processed/chat-index/passages.jsonl` (build) and `manifest.json` (what was pushed).
- **Code:** `services/chat/chat_index/`.

## Step by step

### 1. Choose the texts
From the graph it takes every article, lid, onderdeel, chapter title, defined term, ruling
summary and **passage of a ruling's full text** (about 19,000, ADR 0015), and later also topics,
legal questions and holdings. It skips things without their own text
(the law as a whole, courts, parties, other laws), repealed articles, and rulings we only know from
a reference. Each text starts with its citation ("artikel 27 lid 1 onder b WOR: …", or court, date
and ECLI; for a passage also the paragraph numbers and the section, e.g. "Uitspraak Gerechtshof
Amsterdam, 2015-01-16, ECLI:NL:GHAMS:2015:46, r.o. 3.4–3.5 (beoordeling): …"), so a question that
names an article finds it. Texts are cut at 4,000 characters; long
articles are also indexed per lid.

### 2. Compare with the last push
`manifest.json` remembers a fingerprint of every text that was pushed. Only new or changed texts
are embedded again, which saves the daily free allocation. The first push after adding passages
embeds about 19,000 texts; if it stops on the daily allocation, run it again the next day and it
continues where it stopped. Texts whose node has disappeared from the
graph are deleted from the index. `--all` re-embeds everything, for example after changing the
embedding model.

### 3. Make the embeddings
Texts go to Workers AI's multilingual model `@cf/baai/bge-m3` in groups of 50. Busy or failing
requests are retried up to five times, waiting longer each time. All vectors must have the same
length as before; if not, it stops (the index would reject them anyway).

### 4. Store them
Vectors are stored in groups of up to 1,000 under the node's id (or a hash of it when the id is
longer than the 64 bytes Vectorize allows; the real id is kept alongside). After each group the
manifest is saved, so an interrupted run continues where it stopped.

## What it deliberately does not do
- It does not read Neo4j: the graph files are the same data and need no connection.
- It does not run automatically yet. Stale vectors are harmless in the meantime: the chat ignores a
  search hit whose node is no longer in the graph.

## When something goes wrong
- **`data/graph/nodes.jsonl not found`**: build the graph first: `uv run wor-graph build`.
- **`missing CLOUDFLARE_ACCOUNT_ID`**: add it and an API token (permissions: Workers AI read,
  Vectorize edit) to `.env`.
- **`HTTP 4xx … dimensions`** or **`embedding has N dimensions`**: the index was created for
  another model. Recreate it (`docs/workflows/update-chat-index.md`) and run `push --all`.
- **No manifest** (new machine): everything is embedded again and vectors of removed nodes stay
  behind. That is harmless; recreate the index if you want it clean.

## Terms
| Term | Meaning |
|---|---|
| Embedding | A list of numbers representing the meaning of a text |
| Vectorize | Cloudflare's database for embeddings |
| Passage | One text that gets one embedding, belonging to one graph node |
| Manifest | The local record of what was pushed, to send only changes next time |

## Keep this up to date
Update this file in the same commit as any change to the steps above.
