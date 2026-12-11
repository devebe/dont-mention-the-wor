# 0004 – Case law updates are committed directly to main

- Status: accepted
- Date: 2026-12-11

## Context
Decision 0002 sends every change to the WOR text through a pull request, because a change in the law
must be reviewed. Court rulings are different: new rulings are added weekly, they don't change
the law, and a weekly pull request would mostly be noise.

## Decision
The weekly case-law workflow commits and pushes to `main` itself, only when `data/` changed, after
the tests (including the contract tests) pass. Runs never overlap (`concurrency`), and a failed run
writes and commits nothing.

## Consequences
- No human checks each week's rulings before they reach `main`; the extracted parties and articles
  are heuristic and flagged with `confidence`.
- Weekly commits keep the repository active, which also stops GitHub from switching off the monthly
  WOR schedule after 60 quiet days (see 0003).
- The contact address for the API's User-Agent lives in the `RECHTSPRAAK_CONTACT` secret, never in
  the public repository.
