"""Find the versions (toestanden) of a law through the overheid.nl SRU search service."""

from __future__ import annotations

import datetime as dt
import re
from dataclasses import dataclass
from urllib.parse import urlencode

from defusedxml import ElementTree as ET

from .http import Getter

SRU_ENDPOINT = "https://zoekservice.overheid.nl/sru/Search"
PAGE_SIZE = 50
OPEN_END = dt.date(9999, 12, 31)

NS = {
    "sru": "http://docs.oasis-open.org/ns/search-ws/sruResponse",
    "gzd": "http://standaarden.overheid.nl/sru",
    "dcterms": "http://purl.org/dc/terms/",
    "bwb": "http://standaarden.overheid.nl/bwb/terms/",
}

_VERSION_RE = re.compile(r"/bwb/(?P<bwb>BWBR\d{7})/(?P<version>\d{4}-\d{2}-\d{2}_\d+)/xml/")


class SruError(RuntimeError):
    pass


@dataclass(frozen=True)
class Toestand:
    """One consolidated version of a law."""

    bwb_id: str
    title: str
    valid_from: dt.date
    valid_until: dt.date  # OPEN_END when still in force
    xml_url: str

    @property
    def version_id(self) -> str:
        match = _VERSION_RE.search(self.xml_url)
        if not match:
            raise SruError(f"Cannot read version id from {self.xml_url}")
        return match["version"]

    @property
    def open_ended(self) -> bool:
        return self.valid_until == OPEN_END


def search_url(bwb_id: str, start_record: int = 1, page_size: int = PAGE_SIZE) -> str:
    params = {
        "x-connection": "BWB",
        "operation": "searchRetrieve",
        "version": "2.0",
        "query": f"dcterms.identifier=={bwb_id}",
        "startRecord": start_record,
        "maximumRecords": page_size,
    }
    return f"{SRU_ENDPOINT}?{urlencode(params)}"


def _text(element, path: str) -> str:
    found = element.find(path, NS)
    if found is None or not (found.text or "").strip():
        raise SruError(f"Missing {path} in SRU record")
    return found.text.strip()


def parse_response(body: bytes) -> tuple[list[Toestand], int | None]:
    """Return the toestanden on this page and the next start position, if any."""
    try:
        root = ET.fromstring(body)
    except ET.ParseError as error:
        raise SruError(f"SRU response is not valid XML: {error}") from error
    if root.find("sru:numberOfRecords", NS) is None:
        diagnostic = root.find(".//{*}message")
        detail = diagnostic.text if diagnostic is not None else "no numberOfRecords"
        raise SruError(f"Unexpected SRU response: {detail}")

    toestanden = []
    for record in root.iterfind(".//gzd:gzd", NS):
        toestanden.append(
            Toestand(
                bwb_id=_text(record, ".//dcterms:identifier"),
                title=_text(record, ".//dcterms:title"),
                valid_from=dt.date.fromisoformat(
                    _text(record, ".//bwb:geldigheidsperiode_startdatum")
                ),
                valid_until=dt.date.fromisoformat(
                    _text(record, ".//bwb:geldigheidsperiode_einddatum")
                ),
                xml_url=_text(record, ".//bwb:locatie_toestand"),
            )
        )
    next_position = root.find("sru:nextRecordPosition", NS)
    return toestanden, int(next_position.text) if next_position is not None else None


def list_toestanden(bwb_id: str, get: Getter) -> list[Toestand]:
    """All versions of the law, oldest first."""
    found: list[Toestand] = []
    start: int | None = 1
    while start is not None:
        page, start = parse_response(get(search_url(bwb_id, start)))
        found.extend(page)
        if not page:
            break
    wrong = {t.bwb_id for t in found} - {bwb_id}
    if wrong:
        raise SruError(f"SRU returned records for other laws: {sorted(wrong)}")
    if not found:
        raise SruError(f"SRU returned no versions for {bwb_id}")
    return sorted(found, key=lambda t: (t.valid_from, t.version_id))


def select_current(toestanden: list[Toestand], today: dt.date) -> Toestand:
    """The version in force on `today`."""
    in_force = [t for t in toestanden if t.valid_from <= today <= t.valid_until]
    if not in_force:
        raise SruError(f"No version in force on {today.isoformat()}")
    return max(in_force, key=lambda t: (t.valid_from, t.version_id))
