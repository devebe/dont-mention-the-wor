"""Checks that committed case-law data honours docs/contracts/caselaw-to-graph.md."""

import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
RECORDS = ROOT / "data" / "caselaw" / "rulings.jsonl"
RAW = ROOT / "data" / "raw" / "rechtspraak"
FIELDS = [
    "ecli", "document_type", "court", "court_code", "decision_date", "publication_date",
    "case_number", "procedures", "legal_areas", "summary", "url", "parties",
    "parties_confidence", "wor_articles", "matched_terms", "source_modified",
]  # fmt: skip

pytestmark = pytest.mark.skipif(not RECORDS.exists(), reason="no case law collected yet")


def _records():
    return [json.loads(line) for line in RECORDS.read_text(encoding="utf-8").splitlines()]


def test_records_have_contract_fields_in_order():
    for record in _records():
        assert list(record) == FIELDS
        assert record["parties_confidence"] in {"high", "low"}
        for party in record["parties"]:
            assert party["kind"] in {"works_council", "company", "person"}
            assert party["confidence"] in {"high", "low"}


def test_records_sorted_and_unique():
    from caselaw_ingest.store import ecli_sort_key

    eclis = [r["ecli"] for r in _records()]
    assert eclis == sorted(set(eclis), key=ecli_sort_key)


def test_every_record_has_its_raw_xml():
    for record in _records():
        assert (RAW / (record["ecli"].replace(":", "_") + ".xml")).is_file()
