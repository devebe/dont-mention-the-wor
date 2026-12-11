# Explainer: caselaw-ingest (the court rulings collector)

_Collects published Dutch court rulings about works councils every week, so the chat can point to how
judges have applied the WOR._

## Why it exists
The law text says what the rules are; rulings show how courts apply them, for example when a decision
needs the works council's advice (art. 25 WOR) or consent (art. 27 WOR). This program gathers those
rulings from the judiciary's official open data, keeps them up to date, and records for each one who
the parties were and which WOR articles it discusses.

## At a glance
- **Runs:** every Monday at 05:17 UTC (GitHub Actions), or by hand: `uv run caselaw-ingest update`.
  History is loaded once with `backfill`.
- **Reads:** the Rechtspraak Open Data API (`data.rechtspraak.nl`), only that. No website scraping.
- **Produces:** `data/caselaw/rulings.jsonl` (+ `.csv`), the raw XML of each relevant ruling in
  `data/raw/rechtspraak/`, and `state.json` to remember what it has already seen.
- **Settings:** `services/caselaw/config.toml` (courts, legal areas, search terms, speed).
- **Code:** `services/caselaw/caselaw_ingest/`.

```mermaid
flowchart LR
  A[1. Ask the search index<br>which rulings are new<br>or changed] --> B{2. Seen this<br>version before?}
  B -- yes --> S[Skip: no download]
  B -- no --> C[3. Download<br>the ruling]
  C --> D{4. About works<br>councils?}
  D -- no --> N[Remember as<br>not relevant]
  D -- yes --> E[5. Extract parties,<br>WOR articles, details]
  E --> F[6. Write everything<br>at once]
  N --> F
  S --> F
  F --> G[7. Test, commit,<br>push]
```

## Step by step

### 1. Ask which rulings are new or changed
The judiciary's search index can't search on words, only on details such as court, legal area and
dates. So the program asks broadly: every ruling from the selected courts, in the selected legal
areas, that was **published or changed since the last successful run** (minus one day, to be safe).

- **Courts:** the Hoge Raad and its Advocate-General (Parket), Gerechtshof Amsterdam (home of the
  Ondernemingskamer), and the 11 district courts (rechtbanken), which include the kantonrechter.
  The Ondernemingskamer and kantonrechter have no identifier of their own, so they can't be
  selected more narrowly.
- **Legal areas:** company law (*ondernemingsrecht*) and employment law (*arbeidsrecht*), about
  1,500 rulings a year. All of civil law would be about 15 times more.

The index returns at most 1,000 results per request, so the program fetches page after page until it
has them all.

### 2. Skip what it already has
For every ruling it remembers the "last changed" time it saw. If that hasn't changed, the ruling is
skipped without downloading it. This is what keeps weekly runs small, and the servers unburdened.

### 3. Download the ruling
It downloads the full ruling as XML: details (court, dates, case number, legal areas), the court's
short summary (*inhoudsindicatie*), and the full text.

Throughout, it makes **one request at a time, at most one per second**, and says who it is (the
project name and a contact address) in every request. If the server is busy (HTTP 429) or has a
problem (5xx), it waits, longer each time, and tries again up to five times.

### 4. Decide whether it is about works councils
It searches the summary and full text for the terms in the config:
*ondernemingsraad / ondernemingsraden* (including centrale, groeps- and Europese ondernemingsraad),
*medezeggenschap…*, *personeelsvertegenwoordiging*, *personeelsvergadering*,
*ondernemingsovereenkomst*, *adviesrecht / adviesplichtig* and *instemmingsrecht / instemmingsplichtig*.

**Stricter for the Hoge Raad and its Advocate-General:** they handle all of civil law, so a passing
mention isn't enough. Their rulings count only if they explicitly name the WOR ("Wet op de
ondernemingsraden" or "WOR").

Rulings that don't match are remembered as *not relevant* (so they are never downloaded again), but
not stored.

### 5. Extract the details
For a relevant ruling it records the details from step 3, a link, and three things it works out
itself:
- **Parties.** Read from the header of the ruling, which follows a fixed pattern:
  *inzake* [party] *verzoeker* … *tegen* [party] *verweerster*. WOR cases are requests
  (*verzoekschriftprocedures*), so the roles are *verzoeker* and *verweerder*, or
  *verzoeker/verweerder in cassatie* at the Hoge Raad. Each party is labelled a **works council**
  (name contains ondernemingsraad, COR, GOR, medezeggenschapsraad, …), a **company** (any
  organisation), or a **person** (names of individuals are replaced by the court with
  placeholders like `[verzoeker]`). When the header is unusual the result is marked
  `confidence: low`.
- **WOR articles.** Every citation like "art. 27 lid 4 WOR" or "artikelen 25 en 26 van de Wet op de
  ondernemingsraden" becomes a list such as `["25", "26", "27"]`.
- **Matched terms**, with counts, so it is visible *why* a ruling was included.

### 6. Write everything at once
Nothing is written while the run is busy. Only when everything succeeded does it write the raw XML
files, then `rulings.jsonl` and `.csv` (sorted, so changes show up as small differences), then
`state.json` last. If the run fails halfway, the files stay exactly as they were and the next run
redoes the work.

Rulings the judiciary withdrew, or that no longer match the filter, are removed.

### 7. Commit (on GitHub)
The workflow runs all tests, including a check that the data meets its contract, and, if anything in
`data/` changed, commits it straight to `main` with a message such as
"Weekly scrape: 3 new rulings (2027-01-04)".

## Backfill: loading the history
`uv run caselaw-ingest backfill --since 2015-01-01` walks through history **one month at a time**,
by decision date, saving after each month. If it stops (time limit, network failure, Ctrl-C) the
next run with the same `--since` continues after the last finished month. `--max-minutes` makes it
stop cleanly, which matters on GitHub where a job may run at most 6 hours. Expect about 1,500
downloads per year of history, roughly 25 minutes per year.

## Re-reading without downloading
`uv run caselaw-ingest reparse` rebuilds all records from the stored XML. Use it after improving the
party or article extraction.

## What it deliberately does not do
- It does not use the website's internal search or scrape web pages.
- It does not decide whether a ruling is *important*: it includes anything that matches.
- It does not interpret the rulings; that is for the graph and chat stages.

## Limitations
- **Not every ruling is published.** Courts publish a selection on rechtspraak.nl; many kantonrechter
  decisions never appear.
- **Natural persons are pseudonymised** by the courts (`[verzoeker]`), so their names are unknown.
- **Party roles are worked out from text patterns** and can be wrong for unusual headers; check
  `confidence`.
- **The broad terms catch some side mentions**, e.g. an employment dispute that mentions
  *medezeggenschap* once. `matched_terms` shows how strong each match is.
- **Rulings outside the two legal areas are missed**, and rulings judged *not relevant* are not
  stored, so widening the terms later only affects new or changed rulings unless you backfill again
  after clearing `state.json`.

## When something goes wrong
The run fails, writes nothing, and GitHub emails the repository owner. See
`docs/workflows/ingest-caselaw.md`.

## Terms
| Term | Meaning |
|---|---|
| ECLI | European Case Law Identifier: the unique code of a ruling, e.g. `ECLI:NL:HR:2023:1514` |
| Inhoudsindicatie | The court's short summary of a ruling |
| Ondernemingskamer | Enterprise Chamber of Gerechtshof Amsterdam; handles appeals under art. 26 WOR |
| Kantonrechter | Sub-district judge within a rechtbank; handles most other WOR disputes (art. 36 WOR) |
| Verzoeker / verweerder | Requesting / responding party in a request procedure |
| Cassatie | Appeal to the Hoge Raad on points of law |
| Conclusie (AG) | Advisory opinion of the Advocate-General to the Hoge Raad |
| Atom feed | The list format the search index answers in |

## Keep this up to date
Update this file in the same commit as any change to the steps above.
