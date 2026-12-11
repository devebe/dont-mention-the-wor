"""Command line: `caselaw-ingest update | backfill | reparse`. See docs/explainers/caselaw-ingest.md."""

from __future__ import annotations

import argparse
import datetime as dt
import logging
import os
import sys
import time
from dataclasses import dataclass
from pathlib import Path

from . import api, config as config_module, extract, parse, store as store_module
from .http import Client, FetchError

log = logging.getLogger("caselaw_ingest")
OVERLAP = dt.timedelta(days=1)  # re-ask for a day before the last run: covers time-zone doubt
FIRST_RUN_WINDOW = dt.timedelta(days=7)


@dataclass
class Counts:
    new: int = 0
    updated: int = 0
    removed: int = 0
    not_relevant: int = 0
    skipped: int = 0
    unparseable: int = 0

    def summary(self) -> str:
        return ", ".join(f"{k.replace('_', ' ')} {v}" for k, v in vars(self).items())


def make_client(config: config_module.Config) -> Client:
    return Client(config.user_agent, config.min_interval)


def now_utc() -> dt.datetime:
    return dt.datetime.now(dt.UTC).replace(microsecond=0)


# ---------------------------------------------------------------- processing


def process(entry: api.FeedEntry, client: Client, config, store, counts: Counts) -> None:
    seen = store.seen.get(entry.ecli)
    if entry.deleted:
        if store.remove(entry.ecli):
            counts.removed += 1
        store.seen[entry.ecli] = {"updated": entry.updated, "status": f"deleted-{entry.deleted}"}
        return
    if seen and seen["updated"] == entry.updated:
        counts.skipped += 1  # processed before and unchanged: never download again
        return

    raw = api.content(client, config, entry.ecli)
    try:
        ruling = parse.parse(raw)
    except parse.ParseError as error:
        log.warning("%s: cannot parse (%s); will retry when it changes", entry.ecli, error)
        store.seen[entry.ecli] = {"updated": entry.updated, "status": "unparseable"}
        counts.unparseable += 1
        return

    relevant, matches = extract.relevance(ruling, config)
    if relevant:
        existed = entry.ecli in store.records
        store.put(extract.build_record(ruling, matches), raw)
        if existed:
            counts.updated += 1
        else:
            counts.new += 1
            log.info("new: %s %s", entry.ecli, ruling.summary[:90])
    else:
        if store.remove(entry.ecli):
            counts.removed += 1
        counts.not_relevant += 1
    store.seen[entry.ecli] = {
        "updated": entry.updated,
        "status": "relevant" if relevant else "not-relevant",
    }


def run_update(args, config, store, client) -> Counts:
    started = now_utc()
    last = store.state.get("last_success")
    if args.modified_since:
        since = dt.datetime.fromisoformat(args.modified_since)
    elif last:
        since = dt.datetime.fromisoformat(last) - OVERLAP
    else:
        since = started - FIRST_RUN_WINDOW
        log.info("no previous run: looking back %s days (use `backfill` for history)", FIRST_RUN_WINDOW.days)
    log.info("rulings modified since %s", since.isoformat())

    counts = Counts()
    for entry in api.search(client, config, modified_since=since.replace(tzinfo=None)):
        process(entry, client, config, store, counts)
    store.state["last_success"] = started.isoformat()
    store.flush()
    return counts


def _months(start: dt.date, end: dt.date):
    month = start.replace(day=1)
    while month <= end:
        following = (month + dt.timedelta(days=32)).replace(day=1)
        yield month, min(following - dt.timedelta(days=1), end)
        month = following


def run_backfill(args, config, store, client) -> tuple[Counts, bool]:
    since = dt.date.fromisoformat(args.since)
    until = dt.date.fromisoformat(args.until) if args.until else now_utc().date()
    progress = store.state.get("backfill") or {}
    if progress.get("since") != since.isoformat():
        progress = {"since": since.isoformat(), "started_at": now_utc().isoformat(), "done_through": None}
    deadline = None if args.max_minutes is None else time.monotonic() + args.max_minutes * 60

    counts = Counts()
    remaining = [
        (first, last) for first, last in _months(since, until)
        if not progress["done_through"] or first.strftime("%Y-%m") > progress["done_through"]
    ]
    for index, (first, last) in enumerate(remaining):
        month = first.strftime("%Y-%m")
        if index and deadline is not None and time.monotonic() > deadline:
            log.info("time budget used; stopping after %s. Run again to continue.", progress["done_through"])
            return counts, False
        for entry in api.search(client, config, dates=(first, last)):
            process(entry, client, config, store, counts)
        progress["done_through"] = month
        store.state["backfill"] = progress
        store.flush()  # checkpoint: one month at a time
        log.info("backfill %s done (%s)", month, counts.summary())

    if not store.state.get("last_success"):
        # weekly updates continue from the moment the backfill began
        store.state["last_success"] = progress["started_at"]
    store.flush()
    return counts, True


def run_reparse(store, config) -> Counts:
    """Rebuild every record from stored raw XML, e.g. after improving the extraction. No network."""
    counts = Counts()
    for ecli in sorted(store.records):
        raw = store.raw_path(ecli).read_bytes()
        ruling = parse.parse(raw)
        relevant, matches = extract.relevance(ruling, config)
        if relevant:
            store.put(extract.build_record(ruling, matches), raw)
            counts.updated += 1
        else:
            store.remove(ecli)
            counts.removed += 1
    store.flush()
    return counts


# ---------------------------------------------------------------- entry point


def _github_output(**values) -> None:
    target = os.environ.get("GITHUB_OUTPUT")
    if target:
        with open(target, "a", encoding="utf-8") as handle:
            for key, value in values.items():
                handle.write(f"{key}={value}\n")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="caselaw-ingest", description=__doc__)
    parser.add_argument("--config", type=Path, default=config_module.DEFAULT_PATH)
    parser.add_argument("--data-dir", type=Path, default=Path("data/caselaw"))
    parser.add_argument("--raw-dir", type=Path, default=Path("data/raw/rechtspraak"))
    parser.add_argument("-v", "--verbose", action="store_true")
    commands = parser.add_subparsers(dest="command", required=True)

    update = commands.add_parser("update", help="rulings new or changed since the last run")
    update.add_argument("--modified-since", help="override the start (YYYY-MM-DDTHH:MM:SS)")
    backfill = commands.add_parser("backfill", help="work through history month by month")
    backfill.add_argument("--since", required=True, help="first decision date, e.g. 2015-01-01")
    backfill.add_argument("--until", help="last decision date (default: today)")
    backfill.add_argument("--max-minutes", type=float, help="stop cleanly after this long")
    commands.add_parser("reparse", help="rebuild records from stored XML, without downloading")
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO, format="%(levelname)s %(message)s"
    )
    config = config_module.load(args.config)
    store = store_module.Store(args.data_dir, args.raw_dir)
    client = make_client(config)
    complete = True
    try:
        if args.command == "update":
            counts = run_update(args, config, store, client)
        elif args.command == "backfill":
            counts, complete = run_backfill(args, config, store, client)
        else:
            counts = run_reparse(store, config)
    except (FetchError, api.ApiError) as error:
        log.error("%s", error)
        log.error("nothing from this run was written%s", " after the last finished month" if args.command == "backfill" else "")
        return 1

    changed = counts.new + counts.updated + counts.removed > 0
    log.info("%s; %d requests; %d rulings stored", counts.summary(), client.requests, len(store.records))
    _github_output(new=counts.new, changed=str(changed).lower(), complete=str(complete).lower())
    return 0


if __name__ == "__main__":
    sys.exit(main())
