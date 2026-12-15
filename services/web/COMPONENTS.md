# Components of the site

_The React components of the site (`src/components/`, ADR 0010), one per section of the page, with the
behaviour each owns. Distilled from the prototype (`prototype/src/App.tsx`, one file on purpose).
"Later" marks what is not built yet._

Base Web is only used inside these components (ADR 0010, "contain the dependency").

## Page layout

```
 SidePanel closed: a floating card            SidePanel open (wide screen): a grey
 (8px from the corner, shadow)               aside in the page, 8px margin, 16px corners
┌──────────────────────────────────────┐     ┌──────────────┬─────────────────────┐
│╭────╮ SiteHeader (80px left padding) │     │╭────────────╮│ SiteHeader          │
││ ☰  │                                │     ││ ☰          ││                     │
││ ✎  │──────────────────────────────  │     ││ ✎ Nieuw    ││ Thread              │
│╰────╯ Thread (centred on the page)   │     ││   gesprek  ││                     │
│   EmptyState  (or)  Turn, Turn, …    │     ││ Conversa-  ││                     │
│     QuestionHeading                  │     ││ tionList   ││                     │
│     AnswerHead · AnswerText ·        │     ││  Item  ⋯   ││                     │
│     SourceList · AnswerMeta ·        │     ││────────────││                     │
│     Disclaimer  (or ErrorNotice)     │     ││ UsageMeter ││                     │
│──────────────────────────────────────│     │╰────────────╯│ QuestionForm        │
│ QuestionForm                         │     └──────────────┴─────────────────────┘
└──────────────────────────────────────┘     Open on a phone: full screen.
```

## Text on phones
Under 768px wide all text is 1px smaller (`PHONE_SHRINK` in `theme.ts`), line heights 1.5px. This is
a separate phone theme (`phoneLightTheme`, `phoneDarkTheme`, chosen in `main.tsx`), because Base Web's
text components read only the sizes from the theme and ignore media queries in it. The answer text
(`ANSWER_FONT`) and the source numbers have their own phone sizes. The question box stays 16px:
smaller makes iPhones zoom in when it is tapped.

## Touch targets on phones
Under 768px wide every button is at least 44px high (`TOUCH` in `IconButton.tsx`): the side panel
buttons, profile row and conversation rows grow from 40 to 44px, with 16px instead of 8px between ☰ and the pencil (the card and the header's
clearance follow, `useIconButtonSize`), the send button from 36 to 44px (the question box is then
56px high; its corner is 7px, concentric with the box's 12px), the "⋯" in a row from 32 to 36px (4px inside the row, so the corners stay concentric),
and the example questions and "Opnieuw proberen" get a 44px minimum height. The source numbers in
an answer stay 24px to keep the text lines even; an invisible 44px area around each takes the tap.

## Components

### `AppShell`
Theme provider (light/dark), the layout (side panel beside the page), and the state both columns share (which
conversation is open, whether an answer is pending).
- The page is as high as the visible part of the window (`useVisibleHeight`: the visual viewport, in
  `--app-height`), so on phones the question box stays just above the on-screen keyboard instead of
  being shifted out of view. Android Chrome also gets `interactive-widget=resizes-content` (index.html).
- The theme is a preference, `light`, `dark` or `system` (`localStorage` key `wor-chat:theme`); a
  first visit is `system`, which follows `prefers-color-scheme` and changes along with it. The
  root (`main.tsx`) keeps it; it is changed under profile › Instellingen (`ProfileMenu`).
- Owns the conversations; the side panel only shows them and reports what the visitor did.

### `SiteHeader`
The logo and the open conversation's title (an h2 in body text, ParagraphMedium, centred between the logo and
the floating menu card, or the right edge where there is none; one line, cut off with "…" when too long; nothing for a new, empty conversation). The logo (`public/logo.svg`: a round navy chat bubble with a square bottom-right corner and a white, condensed
"OR" about 60% of its width) is 48px and
carries the site name as its `alt`; the page's h1 "Raad bij medezeggenschap" is there for screen
readers only. (The light/dark switch moved to the profile's Instellingen, see `ProfileMenu`.)
- It is `Thread`'s `header`: it sits at the top of the scrolling area and scrolls away with the
  conversation, so it takes no room while reading. The side panel card stays fixed.
- While the card floats, the header is at least as tall as the card plus 8px above and below
  (`floatingHeaderHeight`: 120px, 136px on phones), so the content starts below the card.
- Takes an `inset` (left padding): 80px while the side panel floats over its corner, so the site
  name is never covered; it slides along with the panel. On phones the card is top right, so the
  80px is `insetRight` (right padding) instead. On phones the name is one size smaller
  and may hyphenate ("medezeg-genschap").
- Later: a link to an "about / how this works" page, and an NL/EN switch for the interface.

### `SidePanel`
An independent component: it gets the conversations, the callbacks (select, new, rename, delete),
a `footer` and an `alert` as props, and keeps its own open/closed state. It tells the page whether
it takes room (`onDockedChange`), so the header can keep clear of it.
- **Anchored**: the card is fixed to the window (`position: fixed`), 8px from the top and left, in
  every state. It never scrolls away, whether the thread or the whole page scrolls. When open on a
  wide screen, an empty slot in the page layout keeps room for it.
- **Closed** (every screen): a floating card, 8px from the top and left of the page (top and **right** on
  phones, below 768px, so it never covers where a line of text starts), 16px corners,
  with a shadow, in frosted glass (`glass()` in `theme.ts`: the
  page colour at 50% opacity, 32px blur), so the conversation shows blurred through it, and the same
  1px outline as the question box (`outlineColor()`). It holds two
  `IconButton`s with 8px around and between them (so the card is 56×104px and the buttons sit at
  16px from the top and left): ☰ "Menu uitklappen" and a pencil "Nieuw gesprek", each with a
  tooltip on hover and keyboard focus. The card takes no room: the conversation is centred on the
  whole page, and the header gets `FLOATING_CLEARANCE` (80px) left padding (right padding on phones).
- **Warning dot**: while closed, ☰ gets a small warning-coloured dot when the page passes an
  `alert` (questions running low, see `UsageMeter`); the alert text is added to the tooltip and the
  button's accessible name ("Menu uitklappen. Nog 2 vragen vandaag."). Open, the dot goes, as the
  meter itself is in view.
- **Open on a wide screen**: the card grows into an aside that is part of the page: grey
  (`backgroundSecondary`), no shadow, 16px corners all round, 8px from the top, left and bottom, at
  most 400px wide (`min(400px, 40vw)`); the page moves aside. ☰ stays exactly where it was (now
  "Menu inklappen"); the pencil stays too and grows into a full-width "Nieuw gesprek" button; below
  them the `ConversationList`, and the footer (the `UsageMeter`, so the space under the question
  box stays free). List rows, heading, note and footer line up with the icons (text at 18px).
  At the very bottom, under a line, the `profile` slot (`ProfileMenu`), 8px in like the buttons at
  the top. It is only reachable while the panel is open.
  Whether it was open is remembered (`localStorage` key `wor-chat:side-panel`); a first visit
  starts closed.
- **Open below 768px** (phones): a full-screen takeover (Base Web `Drawer`, `role="dialog"`, focus
  stays inside, Escape closes). It does not slide in: it starts as the closed card, on top of it,
  and grows to fill the screen from the top right corner, with the 8px card offset moving inside, so ☰
  stays put; 8px on every side, so the lines are even. As it opens, ☰ morphs into × ("Menu sluiten",
  `MenuIcon` in `IconButton.tsx`: the outer lines turn 45° and meet, the middle one fades; 400ms, none
  with reduced motion), and back as it closes. Only here: on a wide screen ☰ stays ☰. Choosing a
  conversation or "Nieuw gesprek" closes it. Not remembered.
- **Colours on the grey panel**: hover is `backgroundTertiary` (buttons and rows), the open
  conversation is a white row (`backgroundPrimary`), the footer line is `backgroundTertiary`;
  Base Web's own hover grey is the panel's colour and would not show.
- **Corners**, all concentric: 16px for the card; 8px for controls (buttons, rows), which sit 8px
  inside it; 4px for what sits 4px inside a row (the "⋯" button, the rename field). All are squircles (`corner-shape: squircle`, a superellipse close
  to Apple's continuous corners) via `corners()` in `theme.ts`; browsers without `corner-shape`
  (Chrome and Edge have it since 139) show ordinary rounded corners.
- **Motion**: 400ms, ease-in-out (`MOTION` in `theme.ts`): size, corner radius, colour and shadow
  change together; the list and the button text fade in. Nothing moves for visitors who prefer
  reduced motion. The list is kept at its full width while the card grows, so it does not re-wrap;
  closed, it is `inert` (not reachable by keyboard or screen reader).
- "New conversation" reuses an empty one instead of piling up empty entries (in `AppShell`).

### `ProfileMenu`
The visitor's profile row at the bottom of the side panel: 40px high, 8px corners, a person icon in
the same 20px slot as ☰ and the pencil, the name, and a ⌃ chevron. Until sign-in is built
(accounts-api, ADR 0013) the name is always "Gast". Clicking it opens a menu above it with
**Instellingen**; signing in and out will join that menu.

### `SettingsDialog`
A modal "Instellingen" (16px corners, above everything else, Escape or × closes it). One section,
**Weergave**, with `ThemeChoice`:
- A segmented control "Thema": **Licht** (sun), **Donker** (moon), **Systeem** (screen). A grey
  track with 8px corners holds three segments with 4px corners (concentric, 4px inside); the chosen
  one is raised (white, or a lighter grey in dark mode, with a shadow).
- Built on native radio buttons, so arrow keys, Tab and screen readers work as for any radio group;
  a focus ring shows on keyboard focus only.
- A line under it: "Volgt de instelling van uw computer of telefoon." (Systeem) or "Onthouden in
  deze browser."

### `IconButton`
A square icon button: 40×40px, 8px corners, a 20px icon centred (no fully rounded buttons on the
site). Its name is the `aria-label` and the tooltip; with `showLabel` it grows into a text button with
the icon in the same place (and no tooltip). No tooltips on phones (below 768px): there is no hover,
and a tap would leave one hanging over the page; screen readers still hear the `aria-label`. Optional warning dot. Also holds `WriteIcon`
(the pencil, drawn after Feather's MIT-licensed "edit" icon).

### `ConversationList`
The heading "Gesprekken" and the saved conversations (newest activity first) as
`ConversationItem`s. No note about storage here: that conversations stay in this browser belongs
on the planned "about / how this works" page.

### `ConversationItem`
One saved conversation.
- Titled by the chat's 3–6 word summary of the first question (chat-api 0.4 `title`, decision
  0011); by the question itself while the first answer is pending, when the chat sends no title, and
  for conversations from before titles; or by the name the visitor gave it, which a summary never
  overwrites (`titleAfterAnswer`). Cut off with "…" on one line, the full title on hover.
- Rows are 40px high (like the panel buttons), with 8px corners; the "⋯" button is 32×32px with
  4px corners (concentric with the row: it sits 4px inside it) and a 20px icon, 4px from the top,
  bottom and right of its row. The rename field (also 4px corners) is
  32px high, so the row keeps its height while editing.
- A "⋯" button appears on hover and on keyboard focus (always on touch screens), with a menu:
  **Naam wijzigen** (the title becomes a text field: Enter or leaving it saves, Escape cancels,
  an empty name keeps the old one) and **Verwijderen** (after a confirmation that names it).
- Renaming does not change the order of the list.

### `Thread`
The scrolling list of turns in the open conversation.
- A new question scrolls up (smoothly; at once with reduced motion) to 16px under the top, or on
  phones to just below the side panel card (`floatingHeaderHeight`, 136px), as the card floats top
  right over the question bubble. The newest turn is at least `--turn-room` tall (the visible height
  above the question box, measured with a `ResizeObserver`), so there is room for that.
- When the answer arrives nothing scrolls: the reader stays where the answer starts. Its parts
  appear one after another (`Turn` `fresh`, `reveal()` in `theme.ts`): the time and AI badge, each
  paragraph and list item 70ms apart (from the 12th together), then the sources, then the
  disclaimer; each fades in over 400ms while rising 6px. Only for answers that arrive while the page
  is open; saved ones show at once; none with reduced motion. While waiting, "Bezig met zoeken en
  antwoorden…" pulses once a second (`PULSE_MS`), always for at least one full pulse: a reply that
  comes back sooner (an error usually does) is held until that second is over.
- Opening a conversation shows its last question at the top.
- The chat does not stream (the whole answer arrives at once); this is how it still reads calmly.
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
rounded except the bottom right, which runs out into an 8px tail with a 45° point (flat along the
bottom edge, 45° back up to the bubble); the bubble sits 8px in, so the tip is on the column's edge. The answer below stays full width on the left, without a bubble.

### `AnswerSteps`
The steps behind an answer, opened from the time in `AnswerHead` ("12 s nagedacht ⌄", a button with
`aria-expanded`; "Stappen" when no time was saved). Closed at first; a small list with a grey line on
its left, between the time and the answer. Only what the response shows, nothing guessed:
1. "Vraag begrepen als: “…”": `search_question`, only when it differs from what was typed (a
   rewritten follow-up). The first thing to check when a follow-up answer seems off
   (`services/web/requirements.md`).
2. "Gezocht in de bronnen: 3 bronnen gebruikt" (the sources the answer cites), or "niets gevonden
   dat de vraag beantwoordt".
3. "Antwoord geschreven door een AI-taalmodel, met de bron bij elke bewering" (model-written answers only).

### `AnswerHead`
The line every answer starts with, above the text: how long it took ("12 s nagedacht", the
browser's own timing, rounded; left out for conversations saved without it), then a neutral
"Gegenereerd door AI" badge. The time opens `AnswerSteps`. The badge on model-written answers (EU AI Act art. 50, ADR 0014; not on the fixed
"not found" text). On phones the badge sits at the right end of the line. The time and the badge text share one
baseline (`alignItems: "baseline"`), though the time is larger. A Base Web tag, text shown
in full (no "…"). There is no "Uit de bronnen" badge: every answer cites its sources anyway, and the
"not found" text says so itself. Screen readers still hear which it was when the answer arrives
(`Thread`).

### `AnswerText`
The answer as plain text in Newsreader Light (300; Regular (400) on phones, below 768px wide) at 18.5px on a 26px line (17.5px on 24.5px on phones) with letter-spacing 0.0085em (0.85%), so its x-height is close to that of the 16px Fira Sans body text (the sources stay in Fira Sans); `[S1]` markers become `CitationRef` links. Never renders HTML from the
API: split on `/(\[S\d+\])/` and build text nodes.
- Lines starting "- " (or "* ", "•") become a real list (`<ul>`, `splitBlocks` in `lib/answerText.ts`):
  no dash, a 6px round bullet in the text colour 8px in from the text edge, 8px from the bullet to
  the text, the bullet centred on the line. 8px above the list. Consecutive item lines form one list; the rest stays
  running text with its line breaks.
- `CitationRef`: superscript `[1]` in IBM Plex Mono; moves focus to its `SourceItem`.
- In code, `QuestionHeading`, `AnswerHead`, `AnswerSteps` and `AnswerMeta` live in `Turn.tsx`;
  `SourceItem` in `SourceList.tsx`; `CitationRef` in `AnswerText.tsx`.

### `SourceList` / `SourceItem`
The cited sources, numbered as in the answer.
- `Citation`: "art. 27 lid 1 WOR" or the ECLI in IBM Plex Mono, linking to the official text in a
  new tab (wetten.overheid.nl, uitspraken.rechtspraak.nl).
- Kind label in Dutch (`wetsartikel (lid)`, `uitspraak`, …), so law and rulings look different.
- The excerpt (up to 300 characters).
- Later: legal standing and "our analysis, not reviewed" labels once the graph has layer C.

### `AnswerMeta`
Model and date, under the answer (the time taken and the AI badge are in `AnswerHead`). Small; for traceability, not for reading.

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
One box with 12px corners (the send button inside has 7px, concentric): a textarea that starts at one line and grows while typing (up to 4 lines, then it
scrolls), with an arrow-up send button inside the box, bottom right.
- No visible label; while empty it shows the placeholder "Stel een vraag". Screen
  readers get the name "Uw vraag over de WOR" from `aria-label`, and the send button is named "Vraag stellen".
- Sticky at the bottom: it is `Thread`'s `footer`, inside the scrolling area, so the turns scroll
  behind it. Its background fades in from top to bottom: the page colour from 0% to 100% opacity, and a 32px backdrop blur masked from none to full (a `::before` layer), with no line above it. The box has a 1px outline when idle, 2px in the focus colour while typing.
- Full width on phones (under 768px, 8px margin); at most 760px wide elsewhere. 16px text, so iPhones
  do not zoom in on focus.
- Past 2 lines (`STACK_AFTER`) the send button moves below the text, on the right, and the text
  gets the full width. 8px between the text and the button either way (beside or below). It moves back beside the text only at 1 line or after sending, so the wider
  text fitting in fewer lines cannot make it flip back and forth while typing.
- Enter sends, Shift+Enter adds a line; the send button is disabled until the question is long
  enough, and shows a spinner while an answer is pending.
- 3–1000 characters; a counter appears near the limit.
- Focus returns to the textarea after an answer.
- Under it, the AI notice (EU AI Act art. 50 lid 1, ADR 0014): one line, "U chat met een
  AI-systeem. Meer uitleg". Always visible, never dismissible, linked to the textarea with
  `aria-describedby`. "Meer uitleg" opens `AiNoticeDialog` with the full explanation.

## Not components: modules
- `chatClient`: the one place that calls `POST /api/chat`. Types from `docs/contracts/chat-api.md`
  (0.4), `src/lib/chatClient.ts`; builds `history` from the last 3 answered turns (grounded answers' text, empty for "not
  found", errors skipped); reads `Retry-After` and `limits`; `GET /api/limits` for the meter.
- `conversationStore` (`src/lib/conversationStore.ts`): conversations in `localStorage`, with a version number in the stored data so
  the format can change later; handles a full storage quota (drop the oldest conversations, say so); carries over the prototype's saved conversations.
- `theme`: our Base Web themes (Fira Sans, Newsreader Light for the answer text, IBM Plex Mono for citations; colours still Base Web's
  defaults).

## Open
- Colours: the prototype still uses Base Web's default palette.
- ~~URL and hosting name~~: the Worker `chat` at https://orchat.devebe.nl (ADR 0012).
