# 0015 – Full text of rulings in the graph and the chat

- Status: accepted
- Date: 2026-12-14

## Context
The chat often answered with the fixed "not found" text. The collection holds 703 rulings, all of
which mention the *ondernemingsraad* or *medezeggenschap(sraad)*, but the graph and the vector
index only used each ruling's *inhoudsindicatie*: the court's own summary, median about 200
characters. The court's reasoning, which is what answers a works council's question, never reached
the chat. Only 196 rulings cite a WOR article explicitly; the other 507 mostly mention the works
council in passing (dismissal and other employment cases), so their summaries rarely matched a
question.

The full text of every ruling is already in the repository: `caselaw-ingest` commits the XML, byte
for byte, to `data/raw/rechtspraak/` (contract caselaw-to-graph 1.0). Measured on a sample, a
ruling is median 26,000 characters (up to 140,000); all 703 together about 22 MB of text.

Options considered for where the text comes from:
- **A. The committed XML** (chosen). No new storage, no downloads, every build reproducible.
- **B. Download during each build.** Re-downloads every ruling weekly (12+ minutes at the court
  site's limit of one request per second) and makes builds depend on that site.

## Decision
1. `wor-graph` reads each ruling's XML and splits its body into **`RulingPassage`** nodes of about
   1,500 characters, never across a section boundary, each with the section kind (facts,
   proceedings, positions of the parties, reasoning, decision, other), the paragraph numbers it
   covers (*r.o.* 3.4–3.6) and its text. Footnotes, images and the header with the parties are left
   out.
2. New relationship `HAS_PASSAGE` (Ruling/Conclusie → RulingPassage, layer source); `CITES_PROVISION`
   may also start from a passage, so a citation is known down to the passage.
3. Every ruling gets `cites_wor` (true when its text cites a WOR article). All rulings stay in;
   `cites_wor` lets retrieval weigh peripheral rulings if the evals show they crowd out better
   sources.
4. `chat-index` embeds every passage. The chat worker shows a passage with its ruling's court, date
   and section, cites it as `ECLI:…, r.o. 3.4–3.6`, links to the ruling, and limits passages from
   one ruling, so that a single long ruling cannot fill the context.
5. All rulings in the collection are absorbed, also the ones that do not cite the WOR.

This adds facts of the source layer only: the text as the court published it, split mechanically.
No interpretation is added, so no legal review is needed for these nodes (relationship model §8).

## Consequences
- The index grows from about 1,100 to roughly 15,000 vectors; one-time embedding cost well under
  $1, and the weekly refresh embeds only the passages of new or changed rulings.
- The graph in Neo4j Aura Free grows by roughly 15,000 nodes and 20,000 relationships, well within
  its limits (200,000 nodes, 400,000 relationships).
- Passages from employment cases that mention the works council only in passing can crowd out
  better sources. Measure with the evals (`docs/workflows/run-evals.md`); `cites_wor` is the lever.
- A passage `id` is stable as long as the court does not republish the ruling with a changed text.
  Passages are facts of the source layer, so nothing reviewed is lost when ids shift.
- Rulings of the Landelijke Commissie voor Geschillen WMS (school *medezeggenschapsraden*) are not
  on rechtspraak.nl and stay out of scope; they fall under another law.
- Contracts: graph-to-chat 0.2, chat-api 0.7 (`sources[].kind` may be `RulingPassage`),
  relationship model 1.2. caselaw-to-graph is unchanged: it already guarantees the XML.
