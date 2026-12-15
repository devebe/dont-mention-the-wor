# 0014 – EU AI Act transparency: AI notice and machine-readable mark

- Status: accepted
- Date: 2026-12-14

## Context
The chat is an AI system that talks directly to people, and its answers are text written by a
language model (Workers AI, ADR 0007). We built the system and offer it under our own name, so we
are its **provider** under the EU AI Act (Regulation (EU) 2024/1689), even though we did not train
the model. It is free of charge, but that makes no difference. Article 50 has applied since
2 August 2026. The Digital Omnibus did not postpone it. The only grace period, to 2 December 2026,
covered art. 50 lid 2 for systems placed on the market *before* 2 August 2026. Ours went live in
December 2026, so it gets no grace period.

What applies to us:
- **Art. 50 lid 1**: people must be told they are interacting with an AI system, unless that is
  obvious to a reasonably well-informed, observant person. The Commission reads "obvious"
  narrowly. Per **art. 50 lid 5**, the notice must be clear and distinguishable, given at the
  latest at the first interaction, and accessible.
- **Art. 50 lid 2**: AI-generated text must be **marked in a machine-readable format** and be
  detectable as artificially generated, as far as technically feasible. A downstream system
  provider may rely on a mark the model provider adds, but stays responsible. Workers AI gives
  no such mark that we can rely on.
- **Art. 50 lid 4** (deployers must label text published to inform the public) does not apply.
  Answers go privately to one user and are not published.
- Not high-risk (Annex III does not list legal information for works councils). **Art. 4** (AI
  literacy) applies to us as provider. This document and the explainers are part of that.

Sources: Commission FAQ "Transparency obligations under Article 50 of the AI Act" (updated
24 July 2026); Commission guidelines on transparency obligations for providers and deployers of AI
systems (20 July 2026); Code of Practice on marking and labelling AI-generated content (10 June
2026, voluntary). We have not signed the Code. Without it, we must show compliance by "other
adequate means", which this ADR records.

## Decision
1. **AI notice under the question box** (art. 50 lid 1): one line, "U chat met een AI-systeem.",
   with a "Meer uitleg" link that opens a dialog. The dialog says that a language model writes
   the answers, that they can be wrong, are not checked by a lawyer and are not legal advice,
   and why the notice is there. The line is visible before the first question, cannot be
   dismissed, and is linked to the textarea with `aria-describedby` so screen readers read it
   with the question box. (Amended 2026-12-14. At first the full text stood under the box, which
   took about a fifth of a phone screen. The answers' disclaimer still carries the same warnings.)
2. **Every answer says it in words**: the disclaimer now starts "Dit antwoord is gegenereerd door
   AI (een taalmodel) …". Each answer opens with a "Gegenereerd door AI" badge, next to the time it
   took. (Amended 2026-12-15: it was the start of the line under the answer; at the top it is seen
   before the answer is read.)
3. **Machine-readable mark** (art. 50 lid 2): the chat-api response carries `ai_generated`
   (chat-api 0.6). It is `true` for model-written answers and `false` for the fixed "not found"
   text. The page keeps it as `data-ai-generated` on each answer, and stored conversations keep
   it in the saved response. Answers stored before 0.6 count as AI-generated when grounded.
4. No text watermarking. We do not control the model's sampling, and there is no common
   standard for watermarking text. We will revisit this when Workers AI or the Code of Practice
   offers a usable one.

## Consequences
- Contract change: chat-api 0.6 (one new required field; backward compatible for the web).
- The notice and the disclaimer must stay; removing or hiding either breaks the law, not just a
  project rule (CLAUDE.md ground rule).
- **Open, not settled by this ADR**: whether a JSON field plus an HTML attribute is "machine-
  readable marking" enough when the answer text is copied out of the page. It is our reading,
  not legal advice, and no lawyer has checked it. If the project gets a legal reviewer
  (relationship-model §8), they should check this ADR. If the UI gets an English version, the
  notice needs an English text too.
- `title` (conversation titles, ADR 0011) is also model-written. It falls under the same
  `ai_generated` flag. It is short, so the art. 50 lid 2 exception for short sequences of letters
  may apply anyway.
