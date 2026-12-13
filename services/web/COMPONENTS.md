# Components of the site

_The React components of the site (`src/components/`, ADR 0010), one per section of the page, with the
behaviour each owns. Distilled from the prototype (`prototype/src/App.tsx`, one file on purpose).
"Later" marks what is not built yet._

Base Web is only used inside these components (ADR 0010, "contain the dependency").

## Page layout

```
┌────┬──────────────────────────────────────────┐   SidePanel expanded (max 400px):
│ ☰  │ SiteHeader                               │   ┌────────────────────────────┐
│ ✎  ├──────────────────────────────────────────┤   │ ☰                        ✎ │
│    │ Thread                                   │   │ ConversationList           │
│    │   EmptyState  (or)  Turn, Turn, …        │   │   ConversationItem   ⋯     │
│    │     QuestionHeading · UnderstoodAs       │   │   ConversationItem   ⋯     │
│    │     GroundedStatus · AnswerText ·        │   │                            │
│    │     SourceList · AnswerMeta ·            │   ├────────────────────────────┤
│    │     Disclaimer  (or ErrorNotice)         │   │ UsageMeter (footer)        │
│    ├──────────────────────────────────────────┤   └────────────────────────────┘
│    │ QuestionForm                             │
└────┴──────────────────────────────────────────┘
 SidePanel, collapsed (56px)
```

## Components

### `AppShell`
Theme provider (light/dark), the layout (side panel beside the page), and the state both columns share (which
conversation is open, whether an answer is pending).
- Remembers light/dark; the first visit follows the system setting (`prefers-color-scheme`).
- Owns the conversations; the side panel only shows them and reports what the visitor did.

### `SiteHeader`
Site name, one line saying it is not an official source, the light/dark switch.
- Later: a link to an "about / how this works" page, and an NL/EN switch for the interface.

### `SidePanel`
An independent component: it gets the conversations, the callbacks (select, new, rename, delete)
and a `footer` as props, and keeps its own open/closed state.
- **Collapsed**: a 56px strip with two round icon buttons, each with a tooltip on hover and on
  keyboard focus: ☰ "Menu uitklappen" and a pencil "Nieuw gesprek".
- **Warning dot**: while collapsed, ☰ gets a small warning-coloured dot when the page passes an
  `alert` (questions running low, see `UsageMeter`); the alert text is added to the tooltip and the
  button's accessible name ("Menu uitklappen. Nog 2 vragen vandaag."). Expanded, the dot goes, as
  the meter itself is in view.
- **Expanded**: the same two buttons in a row (☰ now "Menu inklappen"), the `ConversationList`,
  and the footer at the bottom (the `UsageMeter`, so the space under the question box stays free).
  At most 400px wide (`min(400px, 40vw)`); the width animates unless the visitor prefers reduced motion.
- **Wide screens**: the panel sits beside the page and pushes it aside; whether it was open is
  remembered (`localStorage` key `wor-chat:side-panel`). Starts collapsed on a first visit.
- **Below 768 px** (phones): the collapsed strip stays; expanding opens the panel **over the page**
  (Base Web `Drawer`, `role="dialog"`, backdrop, Escape closes, focus stays inside). Choosing a
  conversation or "Nieuw gesprek" closes it again. Not remembered.
- "New conversation" reuses an empty one instead of piling up empty entries (in `AppShell`).

### `IconButton`
A round icon-only button with its name as `aria-label` and as a tooltip. Also holds `WriteIcon`
(the pencil, drawn after Feather's MIT-licensed "edit" icon).

### `ConversationList`
The heading "Gesprekken", the saved conversations (newest activity first) as `ConversationItem`s,
and a short note that conversations stay in this browser.

### `ConversationItem`
One saved conversation.
- Titled by the first question (or the name the visitor gave it); cut off with "…" on one line,
  the full title on hover (`title`).
- A "⋯" button appears on hover and on keyboard focus (always on touch screens), with a menu:
  **Naam wijzigen** (the title becomes a text field: Enter or leaving it saves, Escape cancels,
  an empty name keeps the old one) and **Verwijderen** (after a confirmation that names it).
- Renaming does not change the order of the list.

### `Thread`
The scrolling list of turns in the open conversation.
- Scrolls to the newest turn when one is added; does not jump while the user is reading higher up.
- Announces a new answer to screen readers (`aria-live="polite"`).
- Shows `EmptyState` for a new conversation.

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
- In code, `QuestionHeading`, `UnderstoodAs`, `GroundedStatus` and `AnswerMeta` live in `Turn.tsx`;
  `SourceItem` in `SourceList.tsx`; `CitationRef` in `AnswerText.tsx`.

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

### `UsageMeter`
At the bottom of the expanded side panel: "Nog 17 van 20 vragen vandaag", from chat-api `limits` (read with
`GET /api/limits` when the page opens, then from every answer and limit error).
- Turns into a warning colour when 3 or fewer questions are left, or the site has 5 or fewer. The
  same rule (`usageAlert`) puts the warning dot on ☰ while the side panel is collapsed.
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
  (0.3), `src/lib/chatClient.ts`; builds `history` from the last 3 answered turns (grounded answers' text, empty for "not
  found", errors skipped); reads `Retry-After` and `limits`; `GET /api/limits` for the meter.
- `conversationStore` (`src/lib/conversationStore.ts`): conversations in `localStorage`, with a version number in the stored data so
  the format can change later; handles a full storage quota (drop the oldest conversations, say so); carries over the prototype's saved conversations.
- `theme`: our Base Web themes (Fira Sans, IBM Plex Mono for citations; colours still Base Web's
  defaults).

## Open
- Colours: the prototype still uses Base Web's default palette.
- URL and hosting name: the site runs as the Worker `chat` at https://chat.raadbijmedezeggenschap.workers.dev; a custom domain later.
