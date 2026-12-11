"""Command line entry point: `wor-ingest fetch`."""

from __future__ import annotations

import argparse
import datetime as dt
import os
import sys
from pathlib import Path

from . import WOR_BWB_ID, http, sru, store


def fetch(args: argparse.Namespace) -> bool:
    """Fetch versions into the data directory. Returns True if anything on disk changed."""
    today = dt.date.fromisoformat(args.today) if args.today else dt.date.today()
    now = dt.datetime.now(dt.UTC)

    toestanden = sru.list_toestanden(args.bwb_id, http.get)
    current = sru.select_current(toestanden, today)
    print(f"{len(toestanden)} versions listed; in force on {today}: {current.version_id}")

    wanted = toestanden if args.all else [current]
    changed = False
    for toestand in wanted:
        result = store.save(args.data_dir, toestand, http.get(toestand.xml_url), now)
        print(f"  {result.version_id}: {result.status}")
        changed |= result.status != "unchanged"

    for version_id in store.refresh_metadata(args.data_dir, toestanden):
        print(f"  {version_id}: metadata refreshed")
        changed = True

    if store.set_current(args.data_dir, current):
        print(f"  current -> {current.version_id}")
        changed = True

    _github_output(changed=str(changed).lower(), version=current.version_id)
    return changed


def _github_output(**values: str) -> None:
    """Expose results to later steps when running in GitHub Actions."""
    target = os.environ.get("GITHUB_OUTPUT")
    if target:
        with open(target, "a", encoding="utf-8") as handle:
            for key, value in values.items():
                handle.write(f"{key}={value}\n")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="wor-ingest", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    fetch_cmd = commands.add_parser("fetch", help="download the WOR version in force")
    fetch_cmd.add_argument("--bwb-id", default=WOR_BWB_ID)
    fetch_cmd.add_argument("--data-dir", type=Path, default=Path("data/raw"))
    fetch_cmd.add_argument("--all", action="store_true", help="also fetch every historical version")
    fetch_cmd.add_argument("--today", help="pretend it is this date (YYYY-MM-DD)")
    args = parser.parse_args(argv)

    try:
        changed = fetch(args)
    except (http.FetchError, sru.SruError, store.ValidationError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    print("changes written" if changed else "no changes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
