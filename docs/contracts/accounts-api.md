# Contract: accounts-api

- Version: 0.1 (draft)
- Producer: `services/accounts` (Cloudflare Worker, to be built; ADR 0013)
- Consumers: `services/web` (the browser), `services/chat/worker` (internal, via a service binding)
- Schema: `schemas/accounts-api.schema.json`
- Requirements: `docs/requirements/accounts-and-sign-in.md`

## Scope
Signing in with an email address and a 6-digit code, the session, the conversations kept for a
signed-in user, and the user's rights (download, delete, change email). Also the small internal
interface the chat uses to recognise a signed-in user. Answers themselves stay in `chat-api`.

All endpoints are on the site's own address, `https://orchat.devebe.nl` (ADR 0012): Cloudflare
routes `/auth/*` and `/account/*` to the accounts Worker. In development: `http://localhost:5173`
(the site's dev server forwards them).

## Common rules

### Requests
- Bodies are JSON (`Content-Type: application/json`), UTF-8.
- **Every request that changes something** (`POST`, `PUT`, `DELETE`) must carry an `Origin` header
  equal to the site's address (or a development address in the Worker's `ALLOWED_ORIGINS`) and the
  JSON content type. Otherwise: `403 forbidden`. This, with `SameSite=Lax`, is the CSRF protection.
- An optional `lang` (`"nl"` | `"en"`, default `"nl"`) in a body or as `?lang=` sets the language of
  error messages and of the code email.

### Session cookie
| Property | Value |
|---|---|
| Name | `__Host-orchat_session` (`orchat_session` over plain `http://localhost` in development) |
| Value | 32 random bytes, base64url; the server stores only its SHA-256 hash |
| Attributes | `HttpOnly; Secure; SameSite=Lax; Path=/`; no `Domain` (host-only: other projects on `devebe.nl` never receive it) |
| Lifetime | `Max-Age` 30 days, renewed on activity (see "Activity") |

The browser sends it by itself; the site never reads it (it can't: `HttpOnly`).

### Errors
Every error has the shape `{"error": {"code": "...", "message": "..."}}`, `message` in `lang`.

| HTTP | `code` | When |
|---|---|---|
| 400 | `invalid_request` | Not JSON, unknown or missing fields, a field out of bounds |
| 400 | `invalid_code` | The code is wrong, expired, already used, or the address had 5 wrong tries (one code for all, so nothing is revealed about which) |
| 401 | `not_signed_in` | No valid session for an endpoint that needs one |
| 403 | `forbidden` | Missing or foreign `Origin`, or not JSON, on a changing request |
| 404 | `not_found` | Unknown path, or a conversation that does not exist **for this user** (another user's conversation looks the same as a missing one) |
| 405 | `method_not_allowed` | Wrong method for the path |
| 409 | `email_in_use` | Changing to an address that already has an account |
| 413 | `too_large` | A conversation over the size limits below |
| 429 | `too_many_codes` | More than 5 codes an hour for one address, or 20 an hour from one network; `Retry-After` |
| 429 | `rate_limited` | Too many requests in a short time; `Retry-After` |
| 503 | `unavailable` | Database or email service unreachable; `Retry-After` |
| 500 | `internal` | Anything else |

## Sign-in

### `POST /auth/code`
Asks for a code. Body: `{"email": "jij@voorbeeld.nl", "lang": "nl"}`.
`email`: 3–254 characters, one `@`, trimmed and lowercased by the server.

`200` → `{"sent": true, "expires_in": 600}`. **Always the same answer**, whether or not the address
has an account (no one can find out who uses the site). A new code replaces any earlier one.

The email (sent by Brevo from `noreply@orchat.devebe.nl`) contains the code, that it is valid for 10
minutes, and that it can be ignored if the reader did not ask for it. **It contains no link**: the
code is typed in, so reading mail on a phone and signing in on a laptop works.

### `POST /auth/verify`
Body: `{"email": "jij@voorbeeld.nl", "code": "123456"}`. `code`: exactly 6 digits.

`200` → `{"user": {"email": "jij@voorbeeld.nl", "created": true}}` with `Set-Cookie`.
`created` is `true` when this sign-in made the account (the first time), so the site can ask
whether to keep the trial conversation. A code works once; after 5 wrong tries for an address,
a new code is needed.

### `GET /auth/session`
`200` → `{"user": {"email": "..."}}` or `{"user": null}`. Never `401`.

### `POST /auth/signout`
Body: `{}` or `{"everywhere": true}` (end every session of this user, on all devices).
`200` → `{"signed_out": true}`, with a `Set-Cookie` that removes the cookie. Also fine without a
session.

## Conversations (signed in only; otherwise `401 not_signed_in`)

A conversation is what the site keeps today in the browser (`services/web`), now stored per user.

| Field | Type | Meaning |
|---|---|---|
| `id` | string, UUID, chosen by the site | Stable id; the same in the browser and on the server |
| `title` | string, 0–120 characters | Shown in the list |
| `title_source` | `"question"` \| `"chat"` \| `"user"` | Where the title came from (first question, chat-api `title`, renamed) |
| `turns` | array, at most 100 | `{question, asked_at, response}`; `question` 3–1000 characters, `asked_at` ISO 8601 UTC, `response` the object the site received from chat-api (an answer or an error), stored as given |
| `created_at`, `updated_at` | ISO 8601 UTC | Set by the server |

Limits: at most **200 conversations** per user and **500 KB** per conversation (its JSON);
over either: `413 too_large`. Retention (below) keeps both well under in practice.

### `GET /account/conversations`
`200` → `{"conversations": [{"id", "title", "title_source", "turn_count", "created_at", "updated_at"}]}`,
newest `updated_at` first, without turns.

### `GET /account/conversations/{id}`
`200` → the full conversation (all fields above).

### `PUT /account/conversations/{id}`
Creates or replaces the conversation. Body: `{"title", "title_source", "turns"}`.
`200` → its summary (as in the list). An `id` that exists for **another** user: `404 not_found`,
and nothing changes.

### `DELETE /account/conversations/{id}`
`200` → `{"deleted": true}`; deleted for good, at once. Also `200` if it was already gone.

## Rights (GDPR art. 15–20)

### `GET /account/export`
`200`, `Content-Disposition: attachment; filename="orchat-gegevens.json"` →
`{"format": "orchat-export/1", "exported_at", "email", "account_created_at", "conversations": [<full conversation>, ...]}`.
Everything held about the user, nothing else exists.

### `DELETE /account`
Body: `{}`. Deletes the account, every conversation, session and code of the user, at once and for
good. `200` → `{"deleted": true}` with the cookie removed.

### `POST /account/email` and `POST /account/email/verify`
Change the address (rectification). First `{"email": "<new>"}` sends a code **to the new address**
(`200 {"sent": true, "expires_in": 600}`, `409 email_in_use` if it has an account), then
`{"email": "<new>", "code": "123456"}` switches it (`200 {"user": {"email": "<new>"}}`). Other
sessions stay signed in.

## Internal: for the chat (service binding, not reachable from the internet)
The chat Worker binds to the accounts Worker and calls two methods (Workers RPC):

| Method | Returns | Meaning |
|---|---|---|
| `session(cookieHeader: string \| null)` | `{"user_id": "<uuid>"} \| null` | Who sent this request, from its `Cookie` header. Never throws for a bad or missing cookie. |
| `touch(user_id: string)` | nothing | Records activity (a question counts as activity). |

`user_id` is opaque and never leaves the back end: the chat uses only a salted hash of it as its
counter key, and never sees the email address.

## Activity and retention
- **Activity** is a sign-in, any `/account/*` request, and a question asked while signed in.
  It renews the cookie and moves the account's 30 days forward.
- A **conversation** is deleted 30 days after its `updated_at`.
- An **account** (email and everything else) is deleted 30 days after its last activity.
- Codes are deleted when used or expired, and at the latest within an hour after their
  per-hour window; ended sessions at once; expired sessions daily.
- Deletion runs daily (a cron trigger) and is final: there are no backups beyond D1's own
  point-in-time recovery, which keeps changes for at most 30 days (to be stated in the privacy
  statement).

## Guarantees
- **Stored per user: the email address and the conversations.** No name, IP address, browser or
  device details, and no tracking. Codes and session tokens are stored only as hashes.
- **Never logged:** codes, cookies, session tokens, email addresses, conversation content. Logs may
  contain paths, status codes and timings only.
- No answer reveals whether an email address has an account (`/auth/code`, `invalid_code`,
  `not_found`).
- A user can only read, change or delete their own conversations.
- Every endpoint answers with `Cache-Control: no-store`.
- Stored conversations keep chat-api responses as received, including their `disclaimer`; the site
  shows it with every answer, also when read back later.

## Changelog
- 0.1 (2026-12-13): first draft: email-code sign-in, session cookie, conversations, export,
  delete, change email, internal session lookup for the chat (ADR 0013).
