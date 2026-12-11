# 0003 – Fetch monthly instead of daily

- Status: accepted (amends the frequency in 0002)
- Date: 2026-12-11

## Context
The WOR changes rarely (31 versions since 2002, the latest in force since 2023-02-18). Amendments
usually take effect on the 1st of a month, often 1 January or 1 July, and are published in the
Staatsblad well before then.

## Decision
Run the scheduled fetch on the 1st of every month at 05:17 UTC. Manual runs remain available for
when a change is known to be coming.

## Consequences
- A change can take up to a month to show up; run the workflow by hand if you know of one sooner.
- GitHub disables scheduled workflows in public repositories after 60 days without repository
  activity. With monthly runs that usually find nothing, this can happen; check the Actions tab, or
  re-enable the workflow when GitHub emails about it.
