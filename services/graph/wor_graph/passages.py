"""Splits a ruling's published XML into passages of about TARGET characters (ADR 0015).

A passage never crosses a section of the ruling ("De feiten", "De beoordeling", ...), keeps the
court's paragraph numbers (r.o. 3.4) and leaves out the header with the parties, footnotes and
images. Pure functions: XML bytes in, passages out."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from defusedxml import ElementTree as ET

RS = "{http://www.rechtspraak.nl/schema/rechtspraak-1.0}"
TARGET = 1500  # characters; start a new passage once this is reached
MAX = 3000  # a single paragraph longer than this is split at sentence ends
MIN_TAIL = 300  # a last passage shorter than this joins the one before, if that stays within MAX

SKIP = {"footnote", "footnote-ref", "mediaobject", "inlinemediaobject", "imageobject", "nr"}

# Section kinds, tried in this order on the lowercased title ("3 De gronden van de beslissing").
_KINDS = [
    ("reasoning", re.compile(r"beoordeling|gronden|overweging|bespreking|kern van de zaak|zaak in het kort"
                             r"|motivering|waarom|analyse|cassatiemiddel|oordeel|juridisch kader")),
    ("decision", re.compile(r"beslissing|dictum|slotsom|^\W*conclusie\W*$")),
    ("proceedings", re.compile(r"procedure|procesverloop|verloop|geding|ontstaan en loop")),
    ("facts", re.compile(r"feiten|achtergrond|inleiding|uitgangspunt")),
    ("positions", re.compile(r"verzoek|verweer|vordering|geschil|standpunt|stelling|grie[fv]|middel")),
]
_ROLE_KIND = {"overwegingen": "reasoning", "procesverloop": "proceedings", "beslissing": "decision"}
_SENTENCE_END = re.compile(r"(?<=[.;:!?])\s+")
_SPACE = re.compile(r"\s+")


@dataclass
class Passage:
    section: str
    section_title: str
    numbers: list[str] = field(default_factory=list)
    text: str = ""


def section_kind(title: str, role: str | None) -> str:
    plain = re.sub(r"^[\d.\s]+", "", title.lower()).strip()
    for kind, pattern in _KINDS:
        if plain and pattern.search(plain):
            return kind
    return _ROLE_KIND.get(role or "", "other")


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _text(element) -> str:
    """Text of an element without footnotes, images and the paragraph number."""
    parts: list[str] = []

    def walk(e) -> None:
        if _local(e.tag) in SKIP:
            if e.tail:
                parts.append(e.tail)
            return
        if e.text:
            parts.append(e.text)
        for child in e:
            walk(child)
            if _local(child.tag) in SKIP:
                continue
            if child.tail:
                parts.append(child.tail)
        parts.append(" ")

    if element.text:
        parts.append(element.text)
    for child in element:
        walk(child)
        if child.tail and _local(child.tag) not in SKIP:
            parts.append(child.tail)
    return _SPACE.sub(" ", "".join(parts)).strip()


def _number(element) -> str:
    nr = element.find(f"{RS}nr")
    return _SPACE.sub(" ", "".join(nr.itertext())).strip().rstrip(".") if nr is not None else ""


def _split_long(text: str) -> list[str]:
    """A paragraph longer than MAX, cut into pieces of about TARGET at sentence ends."""
    if len(text) <= MAX:
        return [text]
    sentences: list[str] = []
    for sentence in _SENTENCE_END.split(text):
        # a stretch without any sentence end is cut hard
        sentences += [sentence[i : i + TARGET] for i in range(0, len(sentence), TARGET)]
    pieces, current = [], ""
    for sentence in sentences:
        if current and len(current) + len(sentence) + 1 > TARGET:
            pieces.append(current)
            current = sentence
        else:
            current = f"{current} {sentence}".strip()
    if current:
        pieces.append(current)
    return pieces


def _units(section, kind: str, title: str):
    """(kind, title, number, text) for every block in reading order; nested sections recurse."""
    for child in section:
        tag = _local(child.tag)
        if tag == "title":
            continue
        if tag == "section":
            yield from _section(child, kind)
            continue
        text = _text(child)
        if text:
            yield kind, title, _number(child) if tag == "paragroup" else "", text


def _section(section, parent_kind: str | None = None):
    title_element = section.find(f"{RS}title")
    title = _text(title_element) if title_element is not None else ""
    own = section_kind(title, section.get("role"))
    kind = own if own != "other" or parent_kind is None else parent_kind
    yield from _units(section, kind, title)


def split(raw: bytes) -> list[Passage]:
    root = ET.fromstring(raw)
    document = root.find(f"{RS}uitspraak")
    if document is None:
        document = root.find(f"{RS}conclusie")
    if document is None:
        return []

    def blocks():
        for child in document:
            tag = _local(child.tag)
            if tag.endswith(".info"):
                continue  # header with court, case number and parties
            if tag == "section":
                yield from _section(child)
            else:
                text = _text(child)
                if text:
                    yield "other", "", _number(child) if tag == "paragroup" else "", text

    out: list[Passage] = []
    current: Passage | None = None
    for kind, title, number, text in blocks():
        for i, piece in enumerate(_split_long(text)):
            line = f"{number} {piece}" if number and i == 0 else piece
            starts_new = (
                current is None
                or (current.section, current.section_title) != (kind, title)
                or (current.text and len(current.text) + len(line) + 1 > TARGET)
            )
            if starts_new:
                if current is not None and current.text:
                    out.append(current)
                current = Passage(kind, title)
            if number and number not in current.numbers:
                current.numbers.append(number)
            current.text = f"{current.text}\n{line}".strip()
    if current is not None and current.text:
        out.append(current)

    merged: list[Passage] = []
    for passage in out:
        previous = merged[-1] if merged else None
        if (previous and len(passage.text) < MIN_TAIL and previous.section == passage.section
                and previous.section_title == passage.section_title
                and len(previous.text) + len(passage.text) + 1 <= MAX):
            previous.text = f"{previous.text}\n{passage.text}"
            previous.numbers += [n for n in passage.numbers if n not in previous.numbers]
        else:
            merged.append(passage)
    return merged
