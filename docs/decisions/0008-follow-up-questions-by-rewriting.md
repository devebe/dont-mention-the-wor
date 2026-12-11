# 0008 – Follow-up questions: rewrite to a standalone question, keep no conversations

- Status: accepted
- Date: 2026-12-12

## Context
Until chat-api 0.1 every question stood alone, so a follow-up such as "en als de OR weigert?" was
searched without its subject and usually got "can't answer". Follow-ups are how people ask. The
chat must stay grounded (every claim cites this answer's sources), keep no personal data, and stay
within the free Workers AI allocation (decision 0007).

Options considered:
- **A.** Search with the previous question plus the follow-up. Cheapest (no extra model call), but
  drifts when the subject changes, and the searched text is hard to inspect.
- **B.** Have the model first rewrite the follow-up into a question that stands on its own, then
  search and answer that. One extra small model call.
- **C.** A, plus carry the previous answer's sources into the new context.

## Decision
- **B.** The client (the web) keeps the conversation and sends the last 3 turns as `history`
  (chat-api 0.2). The Worker rewrites the follow-up with fixed instructions (`src/followup.ts`,
  temperature 0) and returns the result as `search_question`, so users and testers can see how a
  follow-up was understood.
- **`history` feeds only the rewrite.** The model that writes the answer sees the standalone
  question and this answer's sources, never earlier answers. A client can send any `history`, so
  treating it as context for the answer would let made-up "earlier answers" steer what is claimed;
  this way the worst a crafted history can do is change the question, which the user could have
  typed directly.
- If the rewrite is unusable (empty, too long), the Worker falls back to A.
- The service still stores no conversations.

## Consequences
- A follow-up costs one extra model call: very roughly 40–60 neurons and 1–2 seconds more, on top
  of about 100–150 for the answer. If every question were a follow-up, the site limit of 60 a day
  could exceed the free 10,000 neurons; the chat then answers `capacity_reached` until 00:00 UTC
  (no charge on the free plan). Lower `DAILY_LIMIT_TOTAL` if that happens often.
- The answer cannot build on an earlier answer's wording ("explain point 2 in simpler words"
  only works as far as the rewritten question captures it).
- Retrieval quality for follow-ups depends on the rewrite; the evals (`docs/workflows/run-evals.md`)
  should include follow-up cases.
