# 0002 – Scheduled fetch in GitHub Actions, changes via pull request

- Status: accepted; schedule frequency amended by 0003
- Date: 2026-12-11

## Context
The WOR must be checked periodically even when no developer machine is on. Changes to the law should
be seen by a person before they reach the chat.

## Decision
- A daily GitHub Actions workflow runs `wor-ingest fetch`.
- Raw snapshots are committed under `data/raw/` (small: ~380 KB per version, a few versions a year),
  so git history is the archive of every version we have used.
- A change is proposed as a pull request, never pushed straight to `main`.

## Consequences
- The repository setting allowing Actions to create pull requests must be enabled.
- Pull requests opened with the default token do not trigger other workflows, so the fetch workflow
  runs the tests itself.
- Derived data (`data/processed`, `data/graph`) stays out of git and is rebuilt.
