# Explainer: web-prototype (the first website for the chat)

_A one-page website where you can ask the chat questions, keep several conversations and ask
follow-ups. It is a prototype: built to try the look (Base Web, Fira Sans) and to find out which
parts the real site needs, not to be the final site. **Replaced** by the site in `services/web`
(`web.md`), which now runs at its address; the prototype is kept for reference._

## Why it exists
The chat itself (`chat-worker`) only answers programs. People need a page with a question box, the
answer with clickable sources, and the disclaimer. Three quick versions were compared (plain HTML,
NL Design System, Base Web); this is the chosen one (ADR 0010), kept so its lessons are not lost.
`services/web/prototype/COMPONENTS.md` lists what the real site should be made of.

## At a glance
- **Runs:** in the visitor's browser. The files are served by the Cloudflare Worker
  `chat` at `https://chat.raadbijmedezeggenschap.workers.dev`. Locally:
  `npm run dev` in `services/web/prototype` (`http://localhost:5173`).
- **Reads:** nothing on the server. In the browser it calls the chat (`POST /api/chat`,
  `docs/contracts/chat-api.md`).
- **Produces:** nothing on the server. Conversations are saved in the visitor's own browser.
- **Code:** `services/web/prototype/src/` (`App.tsx` holds the whole page; `theme.ts` the fonts).
- **Deploy:** `docs/workflows/deploy-web-prototype.md`.

## Step by step

### 1. Show the page
The browser loads the page and its fonts from the Worker. The fonts (Fira Sans for text, IBM Plex
Mono for citations) come from the site itself, so the visitor's browser makes no requests to
Google or other font services. Light or dark is remembered from the last visit.

### 2. Open the saved conversations
Earlier conversations are read from the browser's own storage (`localStorage`) and listed on the
left, newest first. They never leave the visitor's computer, except as described in step 3.

### 2b. Show how many questions are left
The page asks the chat how many questions this visitor and the whole site have used today
(`GET /api/limits`, which does not count as a question) and shows it under the question box:
"Nog 17 van 20 vragen vandaag". "Hoeveel kan ik vragen?" explains the limits, including that
everyone on one office network shares the count. After every answer the numbers are updated.

### 3. Ask a question
When the visitor sends a question, the page sends it to the chat. If the conversation already has
answers, it also sends the last three questions with their answers, so the chat can understand a
follow-up such as "en als de OR weigert?". A "not found" answer is sent as empty, because its fixed
text says nothing about the subject.

### 4. Show the answer
The answer comes back as plain text with markers like `[S1]`. The page turns only those markers into
links to the numbered sources below the answer; it never treats the answer as HTML. Each source
links to the official text (wetten.overheid.nl or uitspraken.rechtspraak.nl). When the chat
rewrote a follow-up, the page shows how it understood it ("Begrepen als: …"). The disclaimer is shown
under every answer and every error. Questions appear as speech bubbles on the right; answers stay
full width on the left. When a question failed because of the per-minute limit, a countdown shows
when to try again, with a button to retry.

### 5. Save
The conversation, with the full answers, is saved in the browser again, so it can be read back
later without asking the chat.

## What it deliberately does not do
- It has no server code and no accounts: the Worker only hands out the files.
- It does not work well on a phone yet (fixed sidebar); see `COMPONENTS.md`.
- It does not send anything except the question and, for follow-ups, the last three turns.

## When something goes wrong
- **"De chat is niet bereikbaar"**: the chat Worker is down, or the page's address is not in the
  chat's `ALLOWED_ORIGINS` (`services/chat/worker/wrangler.jsonc`); see
  `docs/workflows/deploy-web-prototype.md`.
- **"tijdelijk niet beschikbaar"**: usually Aura Free has paused; see `chat-worker.md`.
- **Conversations gone**: they live in one browser on one computer; clearing site data deletes them.

## Terms
| Term | Meaning |
|---|---|
| Base Web | Uber's library of ready-made page parts (buttons, text boxes, banners) for React |
| React | A way of building web pages out of reusable parts (components) |
| `localStorage` | Storage inside the browser, per website; nothing is sent anywhere |
| Static assets | Files served as they are (the page, scripts, fonts), without code running on the server |

## Keep this up to date
Update this file in the same commit as any change to the steps above.
