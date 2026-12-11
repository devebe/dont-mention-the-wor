# Explainer: wor-ingest (the WOR fetch program)

_Keeps an exact, dated copy of the current Wet op de ondernemingsraden (WOR) in this repository,
taken straight from the government's official source._

## Why it exists
Every answer the chat gives must rest on the law as it is actually in force. Rather than copying the
text by hand, this program gets it from the official Dutch government publication of the law,
notices when it changes, and keeps every version it has used, so we can always show which text an
answer was based on.

## At a glance
- **Runs:** automatically on the 1st of every month (GitHub Actions), or by hand with
  `uv run wor-ingest fetch`.
- **Reads:** two official overheid.nl services: a search service and the file repository.
- **Produces:** the law as an XML file plus a small description file, in `data/raw/BWBR0002747/`.
  When something changed, a pull request for a person to review.
- **Code:** `services/ingest/wor_ingest/`; schedule in `.github/workflows/fetch-wor.yml`.

```mermaid
flowchart LR
  A[1. Ask search service<br>for all versions] --> B[2. Pick version<br>in force today]
  B --> C[3. Download<br>the XML]
  C --> D{4. Is it the<br>right file?}
  D -- no --> X[Stop, write nothing]
  D -- yes --> E{5. New or<br>different?}
  E -- no --> F[Leave as is]
  E -- yes --> G[Save file +<br>description]
  F --> H[6. Update end dates<br>and 'current' pointer]
  G --> H
  H --> I{7. Anything<br>changed?}
  I -- yes --> J[Test, then open<br>pull request]
  I -- no --> K[Done: 'no changes']
```

## Step by step

### 1. Ask which versions of the law exist
Each Dutch law has a fixed ID; for the WOR it is `BWBR0002747`. The program asks the government's
search service (`zoekservice.overheid.nl`) for every version (*toestand*) of that ID. Each answer gives
the date the version took effect, the date it stopped, and where its XML file lives. Currently there
are 31, going back to 2002.

*Checks:* the answer must be a valid search result, and every version must belong to the WOR. If
the service returns an error or another law, the program stops.
*Detail:* the service rejects requests that don't say they want XML (an HTTP 406 error), so the
program asks for XML explicitly.

### 2. Pick the version in force today
Of all versions, it chooses the one whose period covers today's date. Today that is the version that
took effect on 18 February 2023 (`2023-02-18_0`); its end date is open (`9999-12-31`), meaning
"still in force".

*Checks:* if no version covers today, it stops instead of guessing.

### 3. Download the law
It downloads that version's XML file from the official repository
(`repository.officiele-overheidspublicaties.nl`). The file holds the full text, structured into
chapters (*hoofdstukken*), articles (*artikelen*) and paragraphs (*leden*), plus references between
articles. If the download fails it tries up to three times before giving up.

### 4. Check that it is the right file
Before saving anything, it opens the file and confirms:
- it is a law version (a `<toestand>` document),
- it is the WOR (`BWBR0002747`),
- it took effect on the expected date,
- it actually contains articles.

If any check fails, nothing at all is written. A wrong or broken file never replaces a good one.

### 5. Save it, only if it is new or different
It computes a fingerprint (SHA-256 hash) of the file. Then:
- **new version** → saves the XML and a `metadata.json` describing it (dates, source address,
  fingerprint, size, download time);
- **same version, different fingerprint** → the publisher corrected it; the file is replaced and
  marked *updated*. Git history keeps the old one;
- **identical** → touches nothing.

This last rule matters: a month without changes leaves no trace, so any change you do see is real.

### 6. Keep the bookkeeping right
- If an older version we hold has since been replaced, its end date is filled in.
- `current.json` is pointed at the version in force. Later parts (the knowledge graph) read this
  pointer instead of guessing which folder is newest.

### 7. Report, and propose changes for review
The program ends by saying either `changes written` or `no changes`. When it runs on GitHub and
something changed, the workflow:
1. runs all tests, including the check that each saved file matches its fingerprint;
2. puts the change on its own branch (`ingest/wor-<version>`);
3. opens a pull request with a review checklist.

Nothing reaches the main version of the project until a person has looked at the change and merged it.

## What it deliberately does not do
- It never edits the law's text; the file is stored exactly as published.
- It does not interpret the law or build the knowledge graph; that is the next stage.
- It fetches only the version in force, unless asked for all with `--all`.
- It does not merge its own changes.

## When something goes wrong
The run fails with an `error:` message and writes nothing. The runbook,
`docs/workflows/ingest-wor-xml.md`, says what each message means and what to do.

## Terms
| Term | Meaning |
|---|---|
| BWB / BWB-id | *Basiswettenbestand*, the government's database of consolidated laws; each law has an ID |
| Toestand | One consolidated version of a law, valid for a period |
| SRU | The standard search protocol the government's search service uses |
| XML | Structured text format the law is published in |
| Hash / fingerprint | A short code computed from a file; any change to the file changes the code |
| Pull request | A proposed change on GitHub that someone reviews before it is accepted |

## Keep this up to date
Update this file in the same commit as any change to the steps above.
