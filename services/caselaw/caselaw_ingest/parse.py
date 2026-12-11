"""Read one ruling (the XML from /content) into plain Python values."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from defusedxml import ElementTree as ET

NS = {
    "rdf": "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
    "dcterms": "http://purl.org/dc/terms/",
    "psi": "http://psi.rechtspraak.nl/",
}
RS = "{http://www.rechtspraak.nl/schema/rechtspraak-1.0}"
HEADER_LINE_TAGS = {f"{RS}para", f"{RS}bridgehead", f"{RS}title"}
_SPACE = re.compile(r"\s+")


class ParseError(RuntimeError):
    pass


@dataclass
class Ruling:
    ecli: str
    document_type: str  # "Uitspraak" or "Conclusie"
    court: str
    decision_date: str
    publication_date: str
    case_number: str
    procedures: list[str]
    legal_areas: list[str]
    modified: str
    summary: str
    header_lines: list[str] = field(default_factory=list)
    body_text: str = ""

    @property
    def court_code(self) -> str:
        return self.ecli.split(":")[2]  # ECLI:NL:<court>:<year>:<number>

    @property
    def full_text(self) -> str:
        return f"{self.summary}\n{self.body_text}"


def _clean(text: str) -> str:
    return _SPACE.sub(" ", text).strip()


def _text_of(element) -> str:
    return _clean("".join(element.itertext())) if element is not None else ""


def parse(body: bytes) -> Ruling:
    try:
        root = ET.fromstring(body)
    except ET.ParseError as error:
        raise ParseError(f"not valid XML: {error}") from error

    meta = root.find("rdf:RDF/rdf:Description", NS)  # the first one describes the ruling itself
    if meta is None:
        raise ParseError("no rdf:Description metadata")
    one = lambda path: _text_of(meta.find(path, NS))  # noqa: E731
    every = lambda path: [_text_of(e) for e in meta.findall(path, NS)]  # noqa: E731

    ecli = one("dcterms:identifier")
    if not ecli.startswith("ECLI:"):
        raise ParseError(f"unexpected identifier {ecli!r}")

    document = root.find(f"{RS}uitspraak")
    if document is None:
        document = root.find(f"{RS}conclusie")
    header_lines: list[str] = []
    if document is not None:
        info = next((child for child in document if child.tag.endswith(".info")), None)
        if info is not None:
            header_lines = [
                line for e in info.iter() if e.tag in HEADER_LINE_TAGS and (line := _text_of(e))
            ]

    return Ruling(
        ecli=ecli,
        document_type=one("dcterms:type"),
        court=one("dcterms:creator"),
        decision_date=one("dcterms:date"),
        publication_date=one("dcterms:issued"),
        case_number=one("psi:zaaknummer"),
        procedures=every("psi:procedure"),
        legal_areas=every("dcterms:subject"),
        modified=one("dcterms:modified"),
        summary=_text_of(root.find(f"{RS}inhoudsindicatie")),
        header_lines=header_lines,
        body_text=_text_of(document),
    )
