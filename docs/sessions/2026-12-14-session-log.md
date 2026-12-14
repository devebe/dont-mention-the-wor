# Session log – 2026-12-14 (EU AI Act)

Compliance session: checked what the EU AI Act requires of the chat, added the AI notice and the
machine-readable mark, and deployed the chat. Other sessions worked in the same checkout on the
same day (rulings in full text, ADR 0015; theme setting; accounts). Their work is not logged here.

## Timeline

| # | What | Outcome / commit |
|---|---|---|
| 1 | Research: AI Act art. 50 has applied since 2 Aug 2026, and the Digital Omnibus did not postpone it. Lid 1/5: tell people at the latest at the first interaction that they are talking to an AI system. Lid 2: machine-readable mark on AI-generated text. Lid 4 does not apply (answers are not published). We count as provider; no grace period, as we went live after 2 Aug | ADR 0014 |
| 2 | Contract first: chat-api **0.6**, required `ai_generated` (true when the model wrote the answer, false for the fixed "not found" text). Disclaimer now starts "gegenereerd door AI (een taalmodel)". Site: notice under the question box (`aria-describedby`), "Gegenereerd door AI" under answers, `data-ai-generated` in the page. Ground rule added to `CLAUDE.md` | `0d3e714` |
| 3 | Site: already deployed by another session at 22:47 (version `5cd7c91e`), from a commit that includes the AI notice; confirmed in the live JavaScript | — |
| 4 | Chat Worker deployed from `0d3e714` in a separate worktree (version `7f6e7bb9`), **not** from `main`. `main` also holds ADR 0015, whose ruling passages are not in the vector index yet (last updated 12 Dec). Checked live: `ai_generated: true` and the new disclaimer | — |
| 5 | Chat Worker `package-lock.json` was out of sync (`npm ci` failed on `@types/node`). Fix: `@types/node` ^24 as a dev dependency. npm 11.6 also drops the rolldown/lightningcss platform packages when it rewrites the lock (a clean `npm ci` then installs no rolldown binary). Those entries were restored from the old lock; `npm ci` and the tests pass | see commit |

## Decision records
0014: EU AI Act transparency. AI notice under the question box, `ai_generated` mark, no text
watermark for now. Not checked by a lawyer.

## Notes
- To deploy the ADR 0015 chat: `uv run wor-graph build --load`, `uv run chat-index push`, then deploy
  the chat from `main` (`deploy-chat-worker.md`).
- Updating a lock file with npm 11: check afterwards that `@rolldown/binding-*` entries are still
  there, or a clean install breaks the build on every platform.
