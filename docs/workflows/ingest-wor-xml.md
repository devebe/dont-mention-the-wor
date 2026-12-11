# Workflow: ingest-wor-xml

_Fetch the latest WOR XML, detect changes, store a dated snapshot._

- Owner: _(fill in)_
- Trigger: on the 1st of every month at 05:17 UTC by `.github/workflows/fetch-wor.yml`; manually via *Actions → Fetch WOR → Run workflow*, or locally.
- Inputs: overheid.nl SRU search + XML repository (see `docs/domain/sources.md`)
- Outputs: `data/raw/BWBR0002747/` per `docs/contracts/ingest-to-graph.md`; a pull request when something changed

## Steps (automated)
1. List all versions of BWBR0002747 through the SRU search service.
2. Pick the version in force today.
3. Download its XML, validate it, and store it with `metadata.json` if it is new or its hash changed.
4. Refresh metadata of stored versions (e.g. end date once superseded) and move `current.json`.
5. If anything changed: run the tests, then open or update a pull request on branch `ingest/wor-<version>`.

## Running locally
```
uv run wor-ingest fetch            # version in force today
uv run wor-ingest fetch --all      # also every historical version (~31 files, ~12 MB)
uv run wor-ingest fetch --today 2023-02-01   # as if it were that date
```

## Reviewing the pull request
1. Look at which articles changed in the XML diff; each changed `<artikel>` names its official publication in `bron` (e.g. `Stb.2023-29`).
2. Check the glossary and evals for anything the change makes outdated.
3. Merge, then rebuild the knowledge graph (`build-knowledge-graph.md`).

## Verification
- The run log ends with `changes written` or `no changes`.
- CI's contract test passes: every `metadata.json` hash matches its file.

## Failure handling
- **Workflow fails with `error: ...`**: nothing was written. Read the message:
  - `GET ... failed`: overheid.nl unreachable; it will retry tomorrow. Re-run manually if urgent.
  - `SruError` / `ValidationError`: the service's format changed. Update `services/ingest`, and the contract if the output changes.
- **No pull request appears even though the run says `changes written`**: enable *Settings → Actions → General → Allow GitHub Actions to create and approve pull requests*.
- **GitHub pauses the schedule** after 60 days without repository activity: re-enable it under Actions.
