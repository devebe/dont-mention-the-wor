"""Splitting a ruling's full text into passages (ADR 0015), on the real fixture rulings."""

from pathlib import Path

import pytest

from wor_graph import passages
from wor_graph.passages import MAX, section_kind, split

FIXTURES = Path(__file__).resolve().parents[1] / "caselaw" / "fixtures"
XML = sorted(FIXTURES.glob("ECLI_*.xml"))
RS = "http://www.rechtspraak.nl/schema/rechtspraak-1.0"


@pytest.mark.parametrize("title, role, kind", [
    ("3 De beoordeling", None, "reasoning"),
    ("3De gronden van de beslissing", "beslissing", "reasoning"),
    ("4 De beslissing", None, "decision"),
    ("2 De feiten", None, "facts"),
    ("1 Het verloop van het geding", None, "proceedings"),
    ("Het verzoek en het verweer", None, "positions"),
    ("", "overwegingen", "reasoning"),
    ("[a] ,", None, "other"),
])
def test_section_kind(title, role, kind):
    assert section_kind(title, role) == kind


@pytest.mark.parametrize("xml", XML, ids=lambda p: p.stem)
def test_fixture_rulings_split_into_bounded_passages(xml):
    out = split(xml.read_bytes())
    assert out, "every ruling has text"
    assert all(p.text and len(p.text) <= MAX + 20 for p in out)  # + the paragraph number
    assert {p.section for p in out} <= {"facts", "proceedings", "positions", "reasoning", "decision", "other"}


def test_numbers_sections_and_no_footnotes_or_header():
    xml = f"""<open-rechtspraak xmlns="{RS}"><uitspraak>
      <uitspraak.info><para>DE ONDERNEMINGSRAAD VAN X, verzoeker</para></uitspraak.info>
      <section><title><nr>2</nr>De feiten</title>
        <paragroup><nr>2.1</nr><para>De OR adviseerde negatief.<footnote-ref/><footnote><para>Productie 3.</para></footnote></para></paragroup>
      </section>
      <section role="beslissing"><title><nr>3</nr>De gronden van de beslissing</title>
        <paragroup><nr>3.1</nr><para>Het besluit is kennelijk onredelijk.</para></paragroup>
        <paragroup><nr>3.2</nr><para>Art. 25 WOR is geschonden.</para></paragroup>
      </section></uitspraak></open-rechtspraak>""".encode()
    out = split(xml)
    assert [(p.section, p.numbers) for p in out] == [("facts", ["2.1"]), ("reasoning", ["3.1", "3.2"])]
    assert out[0].text == "2.1 De OR adviseerde negatief."
    assert "ONDERNEMINGSRAAD VAN X" not in " ".join(p.text for p in out)


def test_long_paragraph_is_cut_at_sentence_ends():
    sentence = "Dit is een zin over het adviesrecht van de ondernemingsraad. "
    pieces = passages._split_long(sentence * 100)
    assert len(pieces) > 1 and all(len(p) <= passages.TARGET + len(sentence) for p in pieces)
    assert all(p.endswith(".") for p in pieces)
