# Explainer: web (the website for the chat)

_The website where works council members ask questions about the WOR, read the answer with its
sources, keep several conversations and ask follow-ups. It replaces the prototype
(`services/web/prototype`) at the same address._

## Why it exists
The chat itself (`chat-worker`) only answers programs. People need a page with a question box, the
answer with clickable sources, and the disclaimer. The prototype showed which parts that page needs
(`services/web/COMPONENTS.md`); this is the same page built from those parts, with tests, and usable
on a phone.

## At a glance
- **Runs:** in the visitor's browser. The files are served by the Cloudflare Worker `chat` at
  `https://orchat.devebe.nl`; the old address `https://chat.raadbijmedezeggenschap.workers.dev`
  sends visitors there. Locally: `npm run dev` in `services/web` (`http://localhost:5173`).
- **Reads:** nothing on the server. In the browser it calls the chat (`POST /api/chat` and
  `GET /api/limits`, `docs/contracts/chat-api.md` 0.4) on the same address: Cloudflare hands
  `/api/*` to the chat Worker (ADR 0012).
- **Produces:** nothing on the server. Conversations are saved in the visitor's own browser.
- **Code:** `services/web/worker/index.ts` (the redirect from the old address), `services/web/src/`: `components/` (one file per part of the page), `lib/` (talking to
  the chat, saving conversations, reading answer text), `theme.ts` (fonts and colours).
- **Tests:** `services/web/test/` (`npm test`).
- **Deploy:** `docs/workflows/deploy-web.md`.

## Step by step

### 1. Show the page
A visitor on the old address is first sent on to `orchat.devebe.nl`, to the same page. (Their
conversations stay behind with the old address, see "When something goes wrong".) The browser loads the page and its fonts from the Worker. The fonts (Fira Sans for text, IBM Plex
Mono for citations) come from the site itself, so the browser makes no requests to Google or other
font services. Light or dark is what the visitor chose last; on a first visit it follows the
computer's own setting. The visitor changes it in the side panel: the profile row at the bottom
("Gast") › **Instellingen** › Weergave › Thema: Licht, Donker or Systeem (follow the computer,
also when the computer switches later).

### 2. Open the saved conversations
Earlier conversations are read from the browser's own storage (`localStorage`). Conversations asked
on the prototype are carried over. They never leave the visitor's computer, except as described in
step 4. Where the browser refuses storage (a "block site data" setting, common on
work computers), the site still works, but conversations are not kept after the page is closed.

They are listed in the side panel. Closed, the panel is a small floating card in the top left corner
with two buttons: ☰ ("Menu uitklappen") and a pencil ("Nieuw gesprek"); their names appear as a
tooltip when the mouse rests on them. The card takes no room, so the conversation stays centred.
☰ opens the panel with the conversations, newest first. On a computer it becomes a grey panel beside
the page (at most 400px wide) and stays open or closed as the visitor left it; on a phone it fills
the whole screen and closes again once a conversation is chosen.

A long title is cut off with "…". Resting the mouse on a conversation shows a "⋯" button (on a
phone it is always there) with two choices: **Naam wijzigen** (type a new name, Enter saves, Escape
cancels) and **Verwijderen** (after a confirmation that names it).

### 3. Show how many questions are left
The page asks the chat how many questions this visitor and the whole site have used today
(`GET /api/limits`, which does not count as a question) and shows it at the bottom of the side
panel: "Nog 17 van 20 vragen vandaag". When 3 or fewer questions are left (or 5 or fewer for the
whole site) and the panel is collapsed, a small amber dot on ☰ says so; resting the mouse on ☰
shows how many are left. "Hoeveel kan ik vragen?" explains the limits, including that everyone on
one office network shares the count. After every answer the numbers are updated.

### 4. Ask a question
The visitor types a question (3 to 1,000 characters; a counter appears near the end) or clicks an
example. The page sends it to the chat. If the conversation already has answers, it also sends the
last three questions with their answers, so the chat can understand a follow-up such as "en als de
OR weigert?". A "not found" answer is sent as empty, because its fixed text says nothing about the
subject.

Only while developing (`npm run dev`): the question `uitest` is not sent to the chat. After a short
pause the page shows a fixed, long test answer with sources (`src/lib/uiTestAnswer.ts`), to check
the layout without using the AI allowance. The live build does not contain it.

### 5. Show the answer
The question appears as a speech bubble on the right; the answer stays full width on the left. The
answer comes back as plain text with markers like `[S1]`. The page turns only those markers into
round buttons with the source's number inside; it never treats the answer as HTML. Clicking a
button scrolls to that source in the numbered list below the answer. Each source links to the official text (wetten.overheid.nl or
uitspraken.rechtspraak.nl) and says what it is (a law article, a ruling, …). Above the answer, the time it took
("12 s nagedacht") opens the steps behind it: how the chat understood a rewritten follow-up
("Vraag begrepen als: …"), how many sources it used, and that an AI model wrote it. The disclaimer is shown under
every answer and every error. When a question is sent it moves to the top of the screen and the answer
appears right under it, its parts fading in one after another; the page does not jump to the end.

The EU AI Act requires two things here (ADR 0014). Under the question box, a one-line notice says
that the visitor is chatting with an AI system. It is there before the first question and cannot
be closed. Its "Meer uitleg" link opens a short explanation: a language model writes the answers,
they can be wrong and are not legal advice. Each answer written by the model opens with a "Gegenereerd door AI" badge, next to how long it took
("12 s nagedacht"), and
the page keeps the chat's `ai_generated` mark on the answer as `data-ai-generated`, so software can
tell AI-written text apart too.

The thread follows a new answer, unless the visitor has scrolled up to read. Screen readers hear a
short announcement when an answer arrives.

### 6. When it fails
For the per-minute limit, a countdown shows when to try again. For a daily limit, the message says
to come back tomorrow. For anything else (the chat unreachable or briefly unavailable) there is an
"Opnieuw proberen" button that asks the same question again.

### 6b. Give the conversation a title
While the first answer is on its way, the conversation is listed under its question. With that
answer the chat sends a short title of 3 to 6 words ("Instemmingsrecht OR over werkroosters"), and
the page uses it instead. It does not if the visitor renamed the conversation in the meantime, and
if the chat sends no title, the question stays. Follow-ups never change the title. Conversations
saved before titles existed keep their question.

### 7. Save
The conversation, with the full answers, is saved in the browser again, so it can be read back
later without asking the chat. If the browser's storage is full, the oldest conversations are not
saved, and the page says how many.

## What it deliberately does not do
- It has no accounts, and no server code beyond the redirect: the Worker hands out the files.
- It does not send anything except the question and, for follow-ups, the last three turns.
- It has no English interface yet (questions in English do work).

## When something goes wrong
- **"De chat is niet bereikbaar"**: the chat Worker is down, or its route `orchat.devebe.nl/api/*`
  is missing; see `docs/workflows/deploy-web.md`.
- **"tijdelijk niet beschikbaar"**: usually Aura Free has paused; see `chat-worker.md`.
- **Conversations gone**: they live in one browser on one computer, for one address; clearing site
  data deletes them. Conversations from before the move to `orchat.devebe.nl` stay with the old
  address and are not carried over.

## Terms
| Term | Meaning |
|---|---|
| Base Web | Uber's library of ready-made page parts (buttons, text boxes, banners) for React |
| React | A way of building web pages out of reusable parts (components) |
| `localStorage` | Storage inside the browser, per website; nothing is sent anywhere |
| Static assets | Files served as they are (the page, scripts, fonts), without code running on the server |

## Keep this up to date
Update this file in the same commit as any change to the steps above.
