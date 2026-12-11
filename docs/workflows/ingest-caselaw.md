# Workflow: ingest-caselaw

_Collect new and changed court rulings about works councils._

- Owner: _(fill in)_
- Trigger: Mondays 05:17 UTC by `.github/workflows/weekly-scrape.yml`; manually via
  *Actions → Weekly caselaw → Run workflow* (optionally with a backfill date); or locally.
- Inputs: Rechtspraak Open Data API; `services/caselaw/config.toml`; secret `RECHTSPRAAK_CONTACT`
- Outputs: `data/caselaw/`, `data/raw/rechtspraak/` per `docs/contracts/caselaw-to-graph.md`;
  a commit on `main` when data changed

What each step does and why: `docs/explainers/caselaw-ingest.md`.

## Running locally
```
export RECHTSPRAAK_CONTACT=you@example.org          # optional: contact address in the User-Agent
uv run caselaw-ingest update                        # new/changed since last run
uv run caselaw-ingest backfill --since 2015-01-01   # history; re-run the same command to resume
uv run caselaw-ingest backfill --since 2015-01-01 --max-minutes 60
uv run caselaw-ingest reparse                       # re-extract from stored XML, no downloads
```
Never run two at once, locally or alongside the workflow: they would double the load on the
Rechtspraak servers and overwrite each other's state.

## First-time setup
1. Add the repository secret `RECHTSPRAAK_CONTACT` (Settings → Secrets and variables → Actions).
   Use a secret, not a variable: variables appear in public workflow logs.
2. Run the backfill, either locally (about 25 min per year of history) and commit, or via
   *Run workflow* with `backfill_since`, repeating until the commit message no longer says
   "not finished".

## Verification
- The log ends with a line like `new 3, updated 1, removed 0, not relevant 40, skipped 12, …`.
- The contract tests in `tests/contracts/test_caselaw_to_graph.py` pass.
- Spot-check a few new records' `parties` against the ruling on rechtspraak.nl (`url`).

## Failure handling
- **`HTTP 400`**: the API rejected the query, usually a wrong identifier in `config.toml`. Check
  against `https://data.rechtspraak.nl/Waardelijst/Instanties` / `Rechtsgebieden`.
- **`failed after 5 attempts`**: the API is down or overloaded. Nothing was written; the next run
  catches up automatically, because it starts from the last *successful* run.
- **`unparseable` count above 0**: a ruling's XML could not be read. It is retried when the ruling
  changes; if it persists, inspect it with `/content?id=<ECLI>` and adjust `parse.py`.
- **Push rejected**: someone pushed meanwhile; the workflow rebases first, so re-run it.
- **Wrong parties or articles**: fix `extract.py`, add the header as a test case in
  `tests/caselaw/test_parse_and_extract.py`, then run `reparse` and commit.
