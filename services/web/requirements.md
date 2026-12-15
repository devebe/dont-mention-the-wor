# Web front end: requirements and lessons from the test page

_Written 2026-12-12, after a throwaway test page (plain HTML, served on `localhost:5173`) was used to
try the deployed chat Worker. Contract: `docs/contracts/chat-api.md` (0.3)._

## Must have (from the project rules and the contract)
- **Disclaimer with every answer and every error**, as the API returns it (`disclaimer`). Never
  hide it behind a toggle.
- **AI disclosure (EU AI Act art. 50, ADR 0014).** A notice under the question box that the user
  is chatting with an AI system, visible before the first question. Every model-written answer
  says "Gegenereerd door AI" and keeps the API's `ai_generated` mark in the page.
- **Citations are clickable.** The answer is plain text with markers `[S1]`, `[S2]`; each marker
  links to its entry in that answer's source list, and each source links to the official text
  (`sources[].url`, wetten.overheid.nl or uitspraken.rechtspraak.nl). Show `kind`, so law text and
  a ruling look different.
- **"Not found" looks different from an answer.** `grounded: false` is a normal 200 response with a
  fixed text; show it as such (the test page used a "not found in sources" label).
- **Show what is left today** (`limits`, chat-api 0.3), and explain that one network (an office)
  counts as one visitor, so colleagues share the daily questions.
- **Errors by `code`**, not by HTTP status alone: `rate_limited` (wait `Retry-After` seconds),
  `daily_limit` and `capacity_reached` ("try again tomorrow"), `unavailable` / `internal` (retry later).
- **No HTML from the API is ever rendered.** Build the answer from text nodes; split on the markers
  (`/(\[S\d+\])/`) and turn only those into links. No `innerHTML`.
- **Dutch first, English supported.** The API picks the answer language from the question; the UI
  texts need both.

## Conversations (learned with the test page)
- The **browser keeps the conversations** (the service stores none). `localStorage` was enough for
  the test page: a list of conversations, each a list of turns `{question, response}`, newest
  conversation first, titled by its first question, deletable.
- With each question, send the **last 3 answered turns** as `history` (oldest first). Send the
  `answer` text of grounded answers; send an empty `answer` for "not found" turns, whose fixed text
  says nothing about the subject. Skip turns that ended in an error.
- Show **`search_question`** when it differs from what the user typed ("Understood as: …"). It made
  it obvious during testing how a follow-up was read, and it is the first thing to check when an
  answer seems off. It is the first of the steps that open from the time above the answer.
- Saved conversations hold the full responses, so an old conversation can be shown again without
  asking the API. Answers can be long (the 700-token limit was hit once), so keep an eye on the
  `localStorage` size (about 5 MB per site) once there are many conversations.

## Practical lessons
- **CORS:** the Worker only answers browsers from origins in `ALLOWED_ORIGINS` (`wrangler.jsonc`).
  `localhost:5173` was already allowed, so the test page worked without redeploying. A real site
  needs its address added there, or the site and the API served from the same origin.
- Enter sends, Shift+Enter adds a line; disable the button while waiting (answers took a few
  seconds, follow-ups 1–2 s more because of the rewrite step).
- Example questions on an empty conversation helped to get started.
- Each test question counts against the visitor limit (20 a day) and the site limit (60 a day), also
  during development. Plan tests against a local Worker or the test fakes where possible.

## Open (to decide)
- Hosting, build and design system: decided in `docs/decisions/0010-web-frontend-react-base-web.md`
  (own Worker, Vite + TypeScript + React, Base Web in our own theme). Three test pages were compared
  first: plain HTML, NL Design System and Base Web.
- Whether conversations should ever leave the browser (accounts, sharing): not planned; it would
  mean storing personal data.
