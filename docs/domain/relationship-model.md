# Relationship model and its governance

- Status: accepted, version 1.2 (change via the governance rules in §8)
- Date: 2026-12-11
- Decision record: `docs/decisions/0005-interpretation-as-reviewed-claims.md`

This document defines which relationships the knowledge graph may contain, what each one means,
how sure we are of it, and who may change that. The graph builder will enforce it: a relationship
that is not defined here cannot enter the graph.

## 1. Two questions we never mix

Every relationship answers two separate questions:

| | Question | Example |
|---|---|---|
| **Extraction confidence** | Did we read the source correctly? | We are certain ruling X cites art. 27 lid 1 onder b: the text says so. |
| **Legal standing** | How settled is the legal point it supports? | Whether a monthly roster needs consent is still being decided differently by courts. |

A relationship can be certain on the first axis and uncertain on the second. The chat must report
both: "Ruling X decided this (certain); courts do not agree on it (contested)."

## 2. Interpretation is stored as claims, not as edges between rulings

Two rulings don't "contradict" each other as a whole; they give different answers to the **same legal
question**. So interpretation gets its own nodes:

```
(Provision) <-[:ABOUT]- (Topic) <-[:UNDER_TOPIC]- (LegalQuestion)
(Provision) <-[:CONCERNS]- (LegalQuestion) <-[:ANSWERS]- (Holding) <-[:HOLDS]- (Ruling)
                                                            │
                                   (Holding)-[:AGREES_WITH | DISTINGUISHES | CONFLICTS_WITH |
                                              OVERRULES | REFINES | POSSIBLY_CONFLICTS]->(Holding)
```

Two levels, so that navigation can be broad while comparison stays precise:

- **Topic** (wide): a subject tied to a specific place in the law, e.g. *rosters* under
  art. 27 lid 1 onder b, or *reorganisation* under art. 25 lid 1 onder e. Users and the chat navigate
  by topic ("everything about rosters"). Topics are never agreed or contested; they only group.
- **LegalQuestion** (narrow): one precise question about one provision, e.g. *"Is a monthly roster derived
  from an approved base roster a 'regeling' under art. 27 lid 1 onder b?"*. Narrow on purpose: a
  broad question ("are rosters subject to consent?") would put rulings that answer different
  things side by side and produce false conflicts. Agreement, conflict and the status thresholds
  (§5) are only ever judged **within one LegalQuestion**.
- **How questions are made:** a language model proposes, for each ruling, the narrow question(s)
  it answers, under an existing or new Topic. A grouping step then proposes which questions from
  different rulings are the same (`SAME_QUESTION`), and those are merged into one LegalQuestion. All
  of this is `unreviewed` until a reviewer exists; a reviewer can later split, merge or rename.
- **Holding**: what one ruling answers to one question: `yes` / `no` / `depends`, the conditions or
  test applied, a pinpoint (the numbered consideration, e.g. *r.o. 4.3*) and a verbatim quote.
- **Opinion**: what an Advocate-General's opinion (*conclusie*) to the Hoge Raad says about a
  question. Same shape as a Holding (answer, reasoning, pinpoint, quote), but it is **context, not a
  legal direction**: `(Conclusie)-[:OPINES]->(Opinion)-[:ADDRESSES]->(LegalQuestion)`.
- Relationships between holdings carry the interpretation. Relationships between rulings only
  record facts (one cites or appeals the other).

## 3. Relationship catalogue

Each type has a fixed meaning, allowed endpoints, the layers it may come from, and whether a human
must accept it before the chat may rely on it.

Layers: **source** (read directly from the published data), **pattern** (derived by tested rules),
**interpretation** (extracted by a language model), **reviewer** (decided by a person).

### 3.1 Law

| Type | From → To | Meaning | Layers | Review |
|---|---|---|---|---|
| `CONTAINS` | Law → Chapter → Article → Paragraph → Item | Structural part of | source | no |
| `REFERS_TO` | Provision → Provision | The text refers to it (tagged `intref`) | source | no |
| `REFERS_TO_LAW` | Provision → ExternalLaw/Provision | Reference to another law (`extref`) | source | no |
| `DEFINES` | Provision (art. 1) → Term | Defines a term used elsewhere | source | no |
| `USES_TERM` | Provision → Term | Uses a defined term | pattern | no |
| `IN_FORCE_AS` | Provision → ProvisionVersion | The wording valid in a period | source | no |
| `SETS_DEADLINE` | Provision → Deadline | e.g. "binnen een maand" | pattern | yes |
| `OBLIGES` / `ENTITLES` | Provision → Actor | Who must or may act | pattern, interpretation | yes |

### 3.2 Rulings (facts about them)

| Type | From → To | Meaning | Layers | Review |
|---|---|---|---|---|
| `DECIDED_BY` | Ruling → Court | | source | no |
| `PARTY_TO` (role) | Party → Ruling | Role: verzoeker, verweerder, … | pattern | only if `confidence: low` |
| `HAS_PASSAGE` | Ruling → RulingPassage | The passage is part of the ruling's published text, split mechanically by section and paragraph number (ADR 0015) | source | no |
| `CITES_PROVISION` | Ruling, RulingPassage → Provision | The text cites the provision | pattern | no |
| `CITES_RULING` | Ruling → Ruling | The text mentions the other ECLI | source | no |
| `LATER_INSTANCE_OF` (outcome) | Ruling → Ruling | Appeal/cassation in the same case; outcome (affirmed, set aside, …) where the metadata gives it | source | no |
| `HAS_AG_OPINION` (outcome) | Ruling → Conclusie | The Advocate-General's opinion in this case; outcome as recorded by the court, e.g. *conform* (followed) or *contrair* (not followed). A fact about documents, not an interpretation: the Opinion nodes of §2 hold what the opinion says | source | no |
| `DECIDED_UNDER` | Ruling → ProvisionVersion | The wording in force on the decision date | source | no |

### 3.3 Interpretation

| Type | From → To | Meaning | Layers | Review |
|---|---|---|---|---|
| `ABOUT` | Topic → Provision | The place in the law the topic belongs to | interpretation, reviewer | yes |
| `UNDER_TOPIC` | LegalQuestion → Topic | The question belongs to this topic | interpretation, reviewer | yes |
| `SAME_QUESTION` | LegalQuestion ↔ LegalQuestion | Proposed merge: both ask the same thing | interpretation, reviewer | yes |
| `CONCERNS` | LegalQuestion → Provision | The provision the question is about | interpretation, reviewer | yes |
| `HOLDS` | Ruling → Holding | The ruling contains this holding | interpretation | yes |
| `ANSWERS` | Holding → LegalQuestion | The holding answers this question | interpretation | yes |
| `POSSIBLY_CONFLICTS` | Holding ↔ Holding | **Machine-flagged:** different answers to the same question. A to-do for review, never a conclusion | pattern, interpretation | becomes one of the types below |
| `AGREES_WITH` | Holding → Holding | Same answer, same reasoning | interpretation, reviewer | yes |
| `REFINES` | Holding → Holding | Adds a condition or detail without contradicting | reviewer | yes |
| `DISTINGUISHES` | Holding → Holding | Seems different but turns on different facts or a different object | reviewer | yes |
| `CONFLICTS_WITH` | Holding ↔ Holding | Same question, same kind of facts, incompatible answers | reviewer | yes, mandatory |
| `OPINES` | Conclusie → Opinion | The opinion contains this view | interpretation | yes |
| `ADDRESSES` | Opinion → LegalQuestion | The opinion discusses this question | interpretation | yes |
| `FOLLOWED_OPINION` / `DEPARTED_FROM_OPINION` | Holding → Opinion | The Hoge Raad agreed or disagreed with its Advocate-General | interpretation, reviewer | yes |
| `OVERRULES` | Holding → Holding | Only a higher court in the same line (Hoge Raad over a Hof/OK/rechtbank; a Hof over its rechtbank), on the same question, later in time | reviewer | yes, mandatory |

**Explicit and inferred relationships are different evidence.** When a court itself says it departs
from or follows a ruling, the relationship is *explicit* (`evidence.kind: stated`). When we
notice two holdings differ, it is *inferred* (`evidence.kind: inferred`). Inferred relationships are
weaker, and the chat says so.

## 4. Properties every relationship carries

| Property | Values | Purpose |
|---|---|---|
| `layer` | source, pattern, interpretation, reviewer | How it was made |
| `method` | e.g. `bwb:intref`, `regex:wor_articles@1`, `llm:holdings-prompt@1`, `human` | Exactly which rule, prompt or person |
| `evidence` | `{source, locator, quote, kind: stated/inferred}` | Where in the source; verbatim text |
| `extraction_confidence` | high, medium, low | Did we read the source right? |
| `review` | unreviewed, accepted, rejected, needs-discussion | The human decision |
| `reviewed_by`, `reviewed_at`, `review_note` | | Accountability |
| `law_version` | e.g. `2023-02-18_0` | Which wording of the law it concerns |

## 5. Legal standing of a question

Each LegalQuestion gets a status. The builder proposes it from the rules below and a reviewer
confirms it. The chat must show it.

| Status | Rule the builder applies | Chat says |
|---|---|---|
| `settled` | Answered by the Hoge Raad, not contradicted later, wording unchanged since | "The Hoge Raad has decided…" |
| `prevailing` | No Hoge Raad ruling, but **more than 3** consistent holdings from other courts (Ondernemingskamer, Hoven, rechtbanken), no conflict flagged | "Courts consistently hold…, but the Hoge Raad has not ruled" |
| `contested` | At least one accepted `CONFLICTS_WITH` and no higher court has resolved it | "Courts disagree:" both lines, with court, date, and reasoning |
| `unclear` | A `POSSIBLY_CONFLICTS` not yet reviewed, or holdings that answer `depends` without clear conditions | "Rulings point in different directions and have not been assessed; treat with care" |
| `superseded` | The holdings predate a change to the provision's wording | "Decided under older wording (until …); may no longer apply" |
| `open` | No holdings found | "No published case law found on this point" |

**Thresholds depend on the court.** One Hoge Raad holding is enough for `settled`. For all other
courts, more than 3 consistent holdings (so at least 4) are needed for `prevailing`; with 1–3
consistent holdings and no Hoge Raad ruling, the question stays `unclear`. Rulings in the same case
(a ruling and its appeal) count once, so one dispute cannot look like a trend. Both numbers are a
heuristic and live in the graph builder's configuration, not in code.

**Advocate-General opinions never count** towards any status: not for `settled`, not towards the
"more than 3", and an opinion that differs from a holding does not make a question `contested`.
The chat shows them as background ("the Advocate-General advised…, the Hoge Raad followed/did not
follow this").

**Weighing factors** the reviewer considers and records (they don't decide the status on their own):
court level, how recent the ruling is, whether it was upheld or overturned in a later instance, how
often it is cited by later rulings, and whether it was annotated in legal journals.

Background that shapes these rules: Dutch law has no formal binding precedent. Lower courts are not
bound by each other, so two rechtbanken can disagree indefinitely, and that is `contested`, not an
error. Hoge Raad rulings are followed in practice. The Ondernemingskamer is the specialised court
for art. 26 WOR appeals, which gives its consistent case law strong weight there.

## 6. Example from our data

Ruling ECLI:NL:RBMNE:2024:1726 (*"Maandrooster niet instemmingsplichtig"*) recalls that the same
court decided in 2015 (ECLI:NL:RBMNE:2015:1348) that *introducing new base rosters* **is** subject to
consent under art. 27.

A naive comparison ("roster: consent yes" against "roster: consent no") would flag a conflict. The
correct relationship is `DISTINGUISHES`: the base roster and the monthly roster derived from it are
different objects. This is exactly why `POSSIBLY_CONFLICTS` is a to-do for a reviewer and never shown
as a contradiction, and why questions must be narrow.

With the two levels, both rulings sit under the Topic *rosters (art. 27 lid 1 onder b)* but under
different LegalQuestions: *"Is introducing new base rosters subject to consent?"* (2015: yes) and
*"Is a monthly roster derived from an approved base roster subject to consent?"* (2024: no). The chat
presents them as related rulings answering different questions, not as courts disagreeing.

## 7. How the chat may use relationships

**Nothing in the interpretation layer is reviewed by a legal professional yet** (see §8). Until that
changes, the user interface shows a disclaimer on every answer, not only once: the information is
generated from public sources, has not been checked by a lawyer, and must be verified (for example
against the linked rulings, or with a legal adviser) before anyone acts on it. The chat-api contract
makes this disclaimer a required part of every response.

1. **Source and pattern** facts (law text, citations, instances) are stated plainly, with a citation.
2. **Interpretation not yet accepted** is presented as "according to our analysis of [ruling]", with
   a link, never as "the law says".
3. **Legal standing is always shown.** For `contested` and `unclear` questions, the chat presents
   each line and does not pick a winner.
4. **Rejected** relationships are never used.
5. Every answer ends with the sources it relied on.

## 8. Governance

**Current situation: no legal reviewer.** There is nobody yet to review interpretation. Until there
is:
- interpretation relationships stay `review: unreviewed`, and the chat presents them as "according
  to our analysis";
- statuses that need a reviewer (`settled`, `contested`, an `OVERRULES`) are still computed by the
  rules in §5 but shown as **proposed**, e.g. "proposed: settled (Hoge Raad, 2023), not reviewed";
- the disclaimer in §7 is always shown.

The rules below describe how review works once a reviewer is appointed; nothing else has to change
then.

**Who decides what.**
| Change | Who | How |
|---|---|---|
| Add or change a relationship type or status rule | Maintainer + legal reviewer | Edit this document and the machine-readable vocabulary together; contract-change workflow; decision record |
| Accept, reject or reclassify a relationship | Legal reviewer | Review entry (below) |
| `CONFLICTS_WITH`, `OVERRULES`, or a status of `settled` | Legal reviewer, checked by a second person | Two review entries |
| Merge two LegalQuestions that ask the same thing | Legal reviewer | Review entry |

**Reviews are a source, not part of the graph.** The graph is rebuilt from scratch from the law, the
rulings and the reviews. Reviews live in the repository (`data/reviews/*.jsonl`), each one naming the
stable ID of what it judges, the decision, the reviewer, the date and a reason. So a rebuild never
loses a human judgment, and every judgment has a history in git.

**Stable IDs** make that work: provisions by their path in the law (`wor:art:27:lid:1:onder:b`),
rulings by ECLI, holdings by ECLI + pinpoint + question. When re-extraction produces the same holding,
its review still applies. When it can't match, the old review is reported, not silently dropped.

**The builder enforces the model.** It refuses relationship types not in the vocabulary, endpoints
of the wrong kind, missing evidence, and `OVERRULES` from a lower or later-instance-unrelated court.

**Visible backlog.** Each build reports how many relationships are unreviewed, how many possible
conflicts are waiting, and which questions are `unclear`, so the review work stays in view.

## 9. Open points for the review of this draft

Decided (2026-12-11):
- No legal reviewer for now: everything is unreviewed, statuses are *proposed*, and the UI always
  shows a disclaimer (§7, §8).
- Thresholds: 1 Hoge Raad holding for `settled`; more than 3 consistent holdings from other courts
  for `prevailing` (§5).

- Advocate-General opinions are a weaker kind (`Opinion`): additional context, never a legal
  direction, never counted towards a status (§2, §5).

- Two levels: wide Topics for navigation, narrow LegalQuestions for comparison. A model proposes
  questions and merges; unreviewed until a reviewer exists (§2).

Still open:
1. When a reviewer is appointed: is a second reviewer realistic for conflicts and `settled`?

## Changelog
- 1.2 (2026-12-14): added `RulingPassage` and `HAS_PASSAGE`; `CITES_PROVISION` may start from a
  passage (ADR 0015). Source-layer facts only, so no reviewer was needed for this change (§8
  requires one for interpretation).
- 1.1 (2026-12-11): added `HAS_AG_OPINION`, found in the rulings' metadata while building layer A.
  Machine-readable vocabulary: `services/graph/vocabulary.toml` (kept equal to this document by
  `tests/graph/test_build.py::test_vocabulary_matches_model_document`).
- 1 (2026-12-11): first accepted version.
