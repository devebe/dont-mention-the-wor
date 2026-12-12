# Components distilled from the prototype

_Kept as written for the prototype. The site's current list is `../COMPONENTS.md`._

_The prototype (`src/App.tsx`) is one file on purpose. This is the list of React components the real
site (`services/web`, ADR 0010) should have, one per section of the page, with the behaviour each
owns. "Prototype today" notes what the prototype does now and what it gets wrong._

Base Web is only used inside these components (ADR 0010, "contain the dependency").

## Page layout

```
┌──────────────┬──────────────────────────────────────────────┐
│ Conversation │ SiteHeader                                   │
│ List         ├──────────────────────────────────────────────┤
│              │ Thread                                       │
│              │   EmptyState  (or)  Turn, Turn, …            │
│              │     QuestionHeading · UnderstoodAs           │
│              │     GroundedStatus · AnswerText · SourceList │
│              │     AnswerMeta · Disclaimer  (or ErrorNotice)│
│              ├──────────────────────────────────────────────┤
│              │ QuestionForm · UsageMeter                    │
└──────────────┴──────────────────────────────────────────────┘
```

## Components

### `AppShell`
Theme provider (light/dark), the two-column layout, and the state both columns share (which
conversation is open, whether an answer is pending).
- Remembers light/dark; the first visit follows the system setting (`prefers-color-scheme`).
- Below about 768 px wide the conversation list becomes a drawer opened from the header.
- _Prototype today:_ fixed 300 px sidebar, so the page is unusable on a phone; theme defaults to light.

### `SiteHeader`
Site name, one line saying it is not an official source, the light/dark switch.
- Later: a link to an "about / how this works" page, and an NL/EN switch for the interface.
- _Prototype today:_ name, note and switch; no about link, Dutch interface only.

### `ConversationList`
The saved conversations: "new conversation", select, delete.
- Newest activity first; titled by the first question.
- "New conversation" reuses an empty one instead of piling up empty entries.
- Delete per conversation, with a confirmation that names it; keyboard reachable.
- A short note that conversations stay in this browser.
- _Prototype today:_ only the open conversation can be deleted, from a button under the list.

### `Thread`
The scrolling list of turns in the open conversation.
- Scrolls to the newest turn when one is added; does not jump while the user is reading higher up.
- Announces a new answer to screen readers (`aria-live="polite"`).
- Shows `EmptyState` for a new conversation.
- _Prototype today:_ always scrolls to the bottom; no live region.

### `EmptyState`
Example questions that ask themselves when clicked, in Dutch and one in English.

### `Turn`
One question and what came back. Chooses between pending, answer and error.
- Pending: a quiet "searching and answering…" line.
- Contains the parts below.

### `QuestionHeading`
The question as typed, as a heading (so the thread can be navigated by headings), in a speech
bubble on the right: light blue (`#E7F0FD`; dark mode `#1C3150`), 8px/12px padding, all corners
rounded except the bottom right. The answer below stays full width on the left, without a bubble.

### `UnderstoodAs`
`search_question`, only when it differs from what was typed ("Begrepen als: …"). The first thing to
check when a follow-up answer seems off (`services/web/requirements.md`).

### `GroundedStatus`
"Uit de bronnen" or "Niet gevonden in de bronnen" (`grounded`).

### `AnswerText`
The answer as plain text; `[S1]` markers become `CitationRef` links. Never renders HTML from the
API: split on `/(\[S\d+\])/` and build text nodes.
- `CitationRef`: superscript `[1]` in IBM Plex Mono; moves focus to its `SourceItem`.

### `SourceList` / `SourceItem`
The cited sources, numbered as in the answer.
- `Citation`: "art. 27 lid 1 WOR" or the ECLI in IBM Plex Mono, linking to the official text in a
  new tab (wetten.overheid.nl, uitspraken.rechtspraak.nl).
- Kind label in Dutch (`wetsartikel (lid)`, `uitspraak`, …), so law and rulings look different.
- The excerpt (up to 300 characters).
- Later: legal standing and "our analysis, not reviewed" labels once the graph has layer C.

### `AnswerMeta`
Model, time taken, date. Small; for traceability, not for reading.

### `Disclaimer`
The API's `disclaimer`, on every answer and every error. Never dismissible.

### `ErrorNotice`
By `code`, not HTTP status: `rate_limited` (shows when to try again, from `Retry-After`),
`daily_limit` / `capacity_reached` ("try again tomorrow"), `unavailable` / `internal` / network
(a "try again" button that re-asks the same question).
- _Prototype today:_ message, a live countdown for `rate_limited`, and a retry button (disabled
  during the countdown; hidden for the "try again tomorrow" codes).

### `UsageMeter`
Under the question box: "Nog 17 van 20 vragen vandaag", from chat-api `limits` (read with
`GET /api/limits` when the page opens, then from every answer and limit error).
- Turns into a warning colour when 3 or fewer questions are left, or the site has 5 or fewer.
- Mentions the site total only when it runs low (10 or fewer).
- A "Hoeveel kan ik vragen?" disclosure explains the rules: per minute, per day, the site total,
  that everyone on one network (an office) shares the visitor count, when it resets, and that
  "not found" answers count too.
- Hidden when the chat does not report limits (an older chat version).

### `QuestionForm`
Label, textarea, send button.
- Enter sends, Shift+Enter adds a line; disabled with a spinner while an answer is pending.
- 3–1000 characters; a counter appears near the limit.
- Focus returns to the textarea after an answer.

## Not components: modules
- `chatClient`: the one place that calls `POST /api/chat`. Types from `docs/contracts/chat-api.md`
  (0.3); builds `history` from the last 3 answered turns (grounded answers' text, empty for "not
  found", errors skipped); reads `Retry-After` and `limits`; `GET /api/limits` for the meter.
- `conversationStore`: conversations in `localStorage`, with a version number in the stored data so
  the format can change later; handles a full storage quota (drop the oldest conversations, say so).
- `theme`: our Base Web themes (Fira Sans, IBM Plex Mono for citations; colours still Base Web's
  defaults).

## Open
- Colours: the prototype still uses Base Web's default palette.
- URL and hosting name: the prototype runs as the Worker `chat` at https://chat.raadbijmedezeggenschap.workers.dev; a custom domain later.
