"""The two Rechtspraak Open Data endpoints: /zoeken (search index) and /content (a ruling)."""

from __future__ import annotations

import datetime as dt
from collections.abc import Iterator
from dataclasses import dataclass

from defusedxml import ElementTree as ET

from .config import Config
from .http import Client

ATOM = "{http://www.w3.org/2005/Atom}"


class ApiError(RuntimeError):
    pass


@dataclass(frozen=True)
class FeedEntry:
    ecli: str
    updated: str  # last change to this ECLI or its document
    deleted: str | None  # None, "doc" (document withdrawn) or "ecli" (ECLI replaced)
    summary: str


def parse_feed(body: bytes) -> list[FeedEntry]:
    try:
        root = ET.fromstring(body)
    except ET.ParseError as error:
        raise ApiError(f"search response is not valid XML: {error}") from error
    if root.tag != f"{ATOM}feed":
        raise ApiError(f"search response is not an Atom feed: <{root.tag}>")
    entries = []
    for entry in root.iter(f"{ATOM}entry"):
        ecli = (entry.findtext(f"{ATOM}id") or "").strip()
        if not ecli.startswith("ECLI:"):
            raise ApiError(f"feed entry without ECLI: {ecli!r}")
        entries.append(
            FeedEntry(
                ecli=ecli,
                updated=(entry.findtext(f"{ATOM}updated") or "").strip(),
                deleted=entry.get("deleted"),
                summary=(entry.findtext(f"{ATOM}summary") or "").strip(),
            )
        )
    return entries


def search(
    client: Client,
    config: Config,
    *,
    dates: tuple[dt.date, dt.date] | None = None,
    modified_since: dt.datetime | None = None,
) -> Iterator[FeedEntry]:
    """Every entry matching the configured courts and legal areas, following all pages."""
    base: list[tuple[str, str]] = [("creator", c) for c in config.creators]
    base += [("subject", s) for s in config.subjects]
    base += [("return", "DOC"), ("sort", "ASC"), ("max", str(config.page_size))]
    if dates:
        base += [("date", dates[0].isoformat()), ("date", dates[1].isoformat())]
    if modified_since:
        base.append(("modified", modified_since.strftime("%Y-%m-%dT%H:%M:%S")))

    offset = 0  # "from" is a zero-based offset (verified against the live API)
    while True:
        page = parse_feed(client.get(f"{config.base_url}/zoeken", base + [("from", str(offset))]))
        yield from page
        if len(page) < config.page_size:
            return
        offset += len(page)


def content(client: Client, config: Config, ecli: str) -> bytes:
    return client.get(f"{config.base_url}/content", [("id", ecli)])
