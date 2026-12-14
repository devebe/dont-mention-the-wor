# Contracts

A contract is the agreed shape and meaning of what one part hands to the next.
Services may change freely on the inside; contracts change only through `../workflows/contract-change.md`
and must pass `review-checklist.md`.

| Contract | Producer → Consumer |
|---|---|
| `ingest-to-graph.md` | ingest → graph |
| `graph-to-chat.md` | graph → chat |
| `chat-api.md` | chat → web |
| `accounts-api.md` | accounts → web, accounts → chat (internal) |

Machine-readable schemas can live in `schemas/` next to these docs once defined.
