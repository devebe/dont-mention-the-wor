"""Assemble the full graph and write it to data/graph/ (nodes.jsonl, edges.jsonl, report.json)."""

from __future__ import annotations

import datetime as dt
from pathlib import Path

from .graph import Graph, Vocabulary, read_jsonl
from .law import LawBuilder, load_current
from .rulings import RulingsBuilder

WOR_BWB_ID = "BWBR0002747"


def build(raw_dir: Path, caselaw_dir: Path, rulings_raw_dir: Path) -> tuple[Graph, dict]:
    graph = Graph(Vocabulary.load())

    metadata, xml = load_current(raw_dir, WOR_BWB_ID)
    law = LawBuilder(graph, metadata)
    law.build(xml)

    records_path = caselaw_dir / "rulings.jsonl"
    records = read_jsonl(records_path) if records_path.exists() else []
    rulings = RulingsBuilder(graph)
    rulings.build(records, rulings_raw_dir)

    extra = {
        "built_at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        "rulings_in_collection": len(records),
        "unresolved_law_references": law.unresolved,
        "citations_to_articles_not_in_current_law": rulings.dangling_articles,
    }
    return graph, extra
