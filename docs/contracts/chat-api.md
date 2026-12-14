# Contract: chat-api

- Version: 0.7.1 (draft)
- Producer: `services/chat/worker` (Cloudflare Worker)
- Consumer: `services/web`
- Uses: `accounts-api` (internal session lookup), from 0.5
- Schema: `schemas/chat-api.schema.json`

## Scope
How the web asks a question and what it gets back: the answer, the sources it cites, the disclaimer,
the machine-readable mark that the answer was written by AI, and the error cases. The web never calls a language model itself; it only calls this endpoint.

## Shape

### Request
`POST /api/chat`, `Content-Type: application/json`

| Field | Type | Required | Meaning |
|---|---|---|---|
| `question` | string, 3–1000 characters after trimming | yes | The user's question, in Dutch or English |
| `lang` | `"nl"` \| `"en"` | no | Language for the fixed texts (disclaimer, "not found"). Default: detected from the question (from the last earlier question if the question itself gives no clue); `nl` if unsure. The answer itself follows the language of the question. |
| `history` | array of at most 3 `{question, answer}` objects, oldest first | no | Earlier turns of the same conversation, for follow-up questions. `question`: 3–1000 characters; `answer`: the `answer` text the chat gave (citation markers allowed), at most 6000 characters, may be empty if there was none. The client keeps the conversation and sends only the last 3 turns. |

The service keeps no conversations. `history` is used only to turn a follow-up ("and if the OR
refuses?") into a question that stands on its own (`search_question`), which is then searched and
answered like any first question. Earlier answers are never shown to the model that writes the
answer, and are never a source: a claim must still cite this answer's own `sources`.

### Response `200`
```json
{
  "answer": "De ondernemer moet instemming vragen voor ... [S1]",
  "grounded": true,
  "sources": [
    {
      "ref": "S1",
      "node_id": "wor:art:27:lid:1:onder:b",
      "kind": "Item",
      "citation": "art. 27 lid 1 onder b WOR",
      "url": "https://wetten.overheid.nl/jci1.3:c:BWBR0002747&artikel=27&lid=1",
      "excerpt": "een regeling op het gebied van ..."
    }
  ],
  "disclaimer": "Dit antwoord is automatisch gegenereerd uit openbare bronnen ...",
  "lang": "nl",
  "model": "@cf/mistralai/mistral-small-3.1-24b-instruct",
  "ai_generated": true,
  "search_question": "Wanneer heeft de ondernemingsraad instemmingsrecht?",
  "truncated": false,
  "limits": {
    "visitor": { "used": 3, "limit": 20 },
    "site": { "used": 15, "limit": 60 },
    "per_minute": 4,
    "resets_at": "2026-12-13T00:00:00Z"
  }
}
```

| Field | Meaning |
|---|---|
| `answer` | Plain text (no HTML; may contain line breaks and `- ` list lines). Every legal claim is followed by one or more markers `[S1]`, `[S2]`, … that refer to `sources[].ref`. |
| `grounded` | `true` if the answer is built from retrieved sources. `false` means nothing relevant was found: `answer` is then a fixed "I can't answer this from the WOR and the collected rulings" text, and `sources` is empty. |
| `sources` | Only the sources the answer actually cites, in order of first citation. Each `ref` in the answer appears here exactly once, and nothing else does. |
| `sources[].node_id` | Stable graph ID (see `graph-to-chat.md`), e.g. `wor:art:27:lid:1`, `ecli:ECLI:NL:HR:2023:1514`. |
| `sources[].kind` | Graph node label: `Article`, `Paragraph`, `Item`, `Term`, `Chapter`, `Ruling`, `Conclusie`, `RulingPassage` (a passage from a ruling's full text, from 0.7), later also `LegalQuestion`, `Holding`, … Clients must show an unknown kind as-is. |
| `sources[].citation` | Human-readable citation: `art. 27 lid 1 onder b WOR` for law, the ECLI for rulings, the ECLI with the paragraph numbers for a passage, e.g. `ECLI:NL:GHAMS:2015:46, r.o. 3.4–3.6`. |
| `sources[].url` | Link to the official text (wetten.overheid.nl, uitspraken.rechtspraak.nl), or `null`. |
| `sources[].excerpt` | Up to 300 characters of the source text, for display; not the full text. |
| `disclaimer` | **Always present.** The web shows it with every answer. |
| `lang` | Language of `disclaimer` and fixed texts. |
| `model` | Model that wrote the answer (for traceability). |
| `ai_generated` | **Always present** (from 0.6). The machine-readable mark required by the EU AI Act, art. 50 lid 2 (ADR 0014): `true` when `answer` (and `title`, if present) was written by the language model; `false` when `answer` is the fixed "not found" text, which no model wrote. Consumers keep it with the answer (stored conversations included) and do not drop it when they display or pass the answer on. |
| `truncated` | `true` if the answer hit the length limit: it then ends at the last complete sentence, followed by a fixed note that it was shortened (in `lang`). |
| `limits` | How much of today's allowance is used, after this question (see "Limits" below). |
| `search_question` | The question as the chat understood, searched and answered it. Equal to `question` (trimmed) when there is no `history`; otherwise the follow-up rewritten to stand on its own, in the language of `question`. The web may show it ("understood as: …") so users can see how a follow-up was read. |
| `title` | **Only on the first question of a conversation** (a request without `history`), and only when it could be made; otherwise absent. A short title for the conversation: 3–6 words naming the subject, at most 60 characters, in the language of `question`, no full stop (e.g. "Instemmingsrecht bij werkroosters"). Written by the chat model from `question` alone; it contains no answer and no citation, and is not a legal claim. The web uses it as the conversation's title; when absent, the web titles the conversation by its first question. |

### Signed in or not (from 0.5)
The chat answers everyone, but counts differently (ADR 0013):

- **Not signed in: a trial.** At most `TRIAL_QUESTIONS` (3) questions a day per network (salted
  IP hash), follow-ups included. The next question gets `401 sign_in_required`. That the trial is
  one conversation is up to the web: the server cannot see conversations, so the web asks to sign
  in before a second one is started.
- **Signed in** (a valid session cookie, checked through `accounts-api`'s internal `session()`):
  counted per account (a salted hash of the account id, never the email), at most
  `DAILY_LIMIT_PER_ACCOUNT` a day; the per-minute limit is per account too. Each question counts
  as activity for the account (`touch`), which keeps it from being deleted.

The request does not change: the browser sends the cookie by itself (same address, ADR 0012).

### Limits
`limits` tells the user how many questions are left today. Shape:

| Field | Meaning |
|---|---|
| `visitor.used` / `visitor.limit` | Questions counted today for whoever is asking, and their daily maximum: per network when not signed in (the trial, limit 3; people on the same office network share it), per account when signed in. |
| `scope` | `"network"` (not signed in: the trial) or `"account"` (signed in). From 0.5. |
| `site.used` / `site.limit` | Questions counted today for the whole site, and its daily maximum (protects the free model allocation). |
| `per_minute` | The maximum per visitor per minute. Only the rule is given: the per-minute count itself is not available. |
| `resets_at` | When the daily counts start again (ISO 8601, UTC midnight). |

Every question that passes the per-minute check is counted, also when nothing relevant is found.

`GET /api/limits` returns `{"limits": {...}, "disclaimer": "..."}` with the counts as they are now,
without counting anything, so the web can show them before the first question. It is not subject
to the per-minute limit.

### Admin: reset limits (from 0.7.1)
Not for the web: for the site's owner, from a terminal (`curl`), when testing used up a day's
questions. See `docs/workflows/reset-usage-limit.md`.

`POST /api/admin/reset-limits` with `Authorization: Bearer <ADMIN_TOKEN>` (a Worker secret).
Optional JSON body `{"site": true}` to reset the whole site's count as well; empty body or
`{}` resets only the caller's own count.

| Case | Response |
|---|---|
| Right token | `200` `{"reset": ["visitor"], "limits": {...}}` (or `["visitor", "site"]`): today's count for whoever calls (the same network, or later the same account, as their questions) is set back to 0; `limits` shows the counts afterwards |
| `ADMIN_TOKEN` not set, token missing or wrong, other method, malformed body | `404 not_found`, as for any unknown path, so the route cannot be discovered |

It is not subject to the per-minute limit, sends no CORS headers (a browser page cannot call it),
and counts nothing. It cannot reset anyone else's count: it only knows the caller's own hash.

### Errors
Every error response has the shape `{"error": {"code": "...", "message": "..."}, "disclaimer": "..."}`.
`sign_in_required`, `daily_limit` and `capacity_reached` errors also carry `limits`.

| HTTP | `code` | When | Web should |
|---|---|---|---|
| 400 | `invalid_request` | Not JSON, `question` missing, too short or too long, unknown `lang`, malformed `history` or more than 3 turns | Show the message |
| 404 | `not_found` | Unknown path | — |
| 405 | `method_not_allowed` | Not `POST` on `/api/chat`, not `GET` on `/api/limits` (`OPTIONS` is allowed on both, for CORS) | — |
| 429 | `rate_limited` | Too many questions from this visitor in a short time | Wait `Retry-After` seconds |
| 401 | `sign_in_required` | Not signed in and the trial's questions for today are used up (0.5) | Ask the user to sign in (accounts-api) |
| 429 | `daily_limit` | A signed-in user's daily number of questions is used up | Say "try again tomorrow" |
| 503 | `capacity_reached` | The site's total daily budget is used up (protects the free model quota) | Say "try again tomorrow" |
| 503 | `unavailable` | The model, vector index or graph database is unreachable | Offer to retry later |
| 500 | `internal` | Anything else | Offer to retry later |

`429` and `503` responses carry a `Retry-After` header (seconds).

## Guarantees
- Every response includes the disclaimer: generated from public sources, not reviewed by a legal
  professional, verify before acting (`docs/domain/relationship-model.md` §7). The web UI shows it
  with every answer.
- `grounded: true` implies at least one source, and every `[S…]` marker in `answer` resolves to an
  entry in `sources`. Markers the model invented are removed before the response is sent.
- The answer only uses the retrieved sources. If they don't answer the question, the response is
  `grounded: false` rather than a guess.
- Interpretation that is not reviewed is presented as "according to our analysis" and legal
  standing is reported as in `relationship-model.md` §7. This holds once the graph contains
  interpretation nodes.
- Follow-ups never widen what counts as a source: `history` only shapes `search_question`; earlier
  answers are not passed to the answering model and cannot be cited.
- The chat itself stores no personal data. `history` is used for the one request and not kept.
  Counting uses a salted hash of the IP address (not signed in) or of the account id (signed in),
  kept at most until the end of the day (UTC); `limits` reports only counts, never an address, id
  or hash. The chat never sees a user's email address. What accounts store is in `accounts-api`.
- An answer never ends mid-sentence: when it reaches the length limit it is cut back to the last
  complete sentence and `truncated` is `true`.
- `title` never carries a claim about the law: it names the subject of the question, is written
  from the question only (never from sources or earlier answers), and a failure to make one never
  fails the answer.
- AI disclosure (EU AI Act, art. 50; ADR 0014): every answer says in `ai_generated` whether a
  language model wrote it, and the disclaimer says in words that the answer is generated by AI.
  The web tells users they are talking to an AI system before their first question (a notice
  under the question box) and keeps the mark in the page with each answer.
- CORS: only origins listed in the Worker's `ALLOWED_ORIGINS` may call the endpoint from a browser.

## Changelog
- 0.7.1 (2026-12-15): `POST /api/admin/reset-limits` for the site's owner, behind the `ADMIN_TOKEN`
  secret: sets the caller's daily count (and optionally the site's) back to 0. No change for the
  web: requests and responses of `/api/chat` and `/api/limits` are unchanged.
- 0.7 (2026-12-14): sources may be passages from a ruling's full text: `kind` `RulingPassage`,
  citation with paragraph numbers, `url` to the ruling (ADR 0015). Backward compatible: no new
  field; a client that does not know the kind shows it as-is.
- 0.6 (2026-12-14): EU AI Act transparency (ADR 0014). New required response field
  `ai_generated` (machine-readable mark, art. 50 lid 2); the disclaimer now says explicitly that
  the answer is generated by AI. Backward compatible for clients: one new field. Conversations
  stored before 0.6 lack it; the web treats a stored grounded answer without it as `true`.
- 0.5 (2026-12-13): accounts (ADR 0013). Not signed in: a trial of 3 questions a day per network,
  then `401 sign_in_required` (new code); signed in: counted per account. New `limits.scope`.
  Requests unchanged. Not backward compatible for an anonymous user's 4th question (it was
  answered; now refused), so web and chat are deployed together.
- 0.4 (2026-12-13): optional `title` on the answer to the first question of a conversation (no
  `history`), a 3–6 word summary for the conversation list (decision 0011). Backward compatible:
  an optional new field; clients that ignore it title conversations by the question as before.
- 0.3 (2026-12-12): `limits` on answers and on `daily_limit` / `capacity_reached` errors;
  `GET /api/limits`; `truncated` on answers. Backward compatible for clients: only new fields and a
  new endpoint.
- 0.2 (2026-12-12): optional `history` (last 3 turns) for follow-up questions; response field
  `search_question`. Backward compatible for clients: 0.1 requests are still valid and answered as before.
- 0.1 (2026-12-11): first shape: single question, cited sources, disclaimer, error codes.
