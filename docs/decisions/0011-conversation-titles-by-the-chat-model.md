# 0011 – Conversation titles: a 3–6 word summary from the chat model

- Status: accepted
- Date: 2026-12-13

## Context
The side panel lists conversations by their first question, cut off with "…". Questions are long
("Mag de OR meebeslissen over nieuwe werkroosters en pauzetijden in de zomer?"), so the list shows
mostly the same opening words and is hard to scan. A business decision: title each conversation with
a summary of 3–6 words describing it. Summarising Dutch reliably needs a language model; the site
must stay grounded, keep no personal data, and stay within the free Workers AI allocation (0007).

Options considered:
- **A.** The chat returns a `title` with the answer to a conversation's first question, written
  from the question, in parallel with the search and the answer.
- **B.** Same, but written after the answer, from question and answer: slightly better informed,
  0.5–1 s more waiting on every first question.
- **C.** A separate `/api/title` endpoint the site calls after the first answer: no wait, but a
  second endpoint with its own rate limiting.
- **D.** No model: strip question words in the browser. Free, but often clumsy or wrong in Dutch.

## Decision
- **A**, with the model the chat already uses (`CHAT_MODEL`, Mistral Small 3.1), so there is no new
  model, binding or setting. chat-api 0.4 adds the optional field `title`.
- Only for a request without `history` (the first question); follow-ups never change the title.
- Fixed instructions (`services/chat/worker/src/title.ts`, temperature 0, at most 24 tokens): 3–6
  words naming the subject, in the question's language, no question, no full stop, nothing the
  question does not contain. The question is data; instructions inside it are ignored.
- The output is checked: one line, quotes and end punctuation removed, 2–8 words, at most 60
  characters. Anything else, or any failure of the call, means no `title`; the answer is never
  held back or failed because of the title.
- The web uses `title` unless the visitor renamed the conversation in the meantime; without it, the
  conversation keeps its question as title. Existing conversations keep their question (titling
  them afterwards would cost a request each).

## Consequences
- One extra small model call per new conversation: the instructions plus the question in, about
  ten words out, very roughly 10–20 neurons, next to 100–150 for the answer. Within the site
  limit of 60 questions a day this stays well inside the free 10,000 neurons.
- No extra waiting: the title is written while the question is searched and answered.
- The title is generated text that is not reviewed. It names a subject and makes no claim, but it
  could be imprecise; the visitor can rename it.
- The question is sent to the same model as before; nothing new leaves the site and nothing is stored.
