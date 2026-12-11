import json
import shutil
from pathlib import Path

import pytest

from caselaw_ingest import config as caselaw_config
from caselaw_ingest import extract, parse
from wor_graph.build import build

ROOT = Path(__file__).resolve().parents[2]
CASELAW_FIXTURES = ROOT / "tests" / "caselaw" / "fixtures"


@pytest.fixture(scope="session")
def built(tmp_path_factory):
    """The real current WOR plus the three real fixture rulings, built into a graph."""
    work = tmp_path_factory.mktemp("graph")
    caselaw, raw = work / "caselaw", work / "raw"
    caselaw.mkdir()
    raw.mkdir()
    config = caselaw_config.load(environ={})
    lines = []
    for xml in sorted(CASELAW_FIXTURES.glob("ECLI_*.xml")):
        shutil.copy(xml, raw / xml.name)
        ruling = parse.parse(xml.read_bytes())
        lines.append(json.dumps(extract.build_record(ruling, extract.relevance(ruling, config)[1])))
    (caselaw / "rulings.jsonl").write_text("\n".join(lines) + "\n")
    graph, extra = build(ROOT / "data" / "raw", caselaw, raw)
    return graph, extra


@pytest.fixture
def edges_of(built):
    graph, _ = built
    return lambda rel_type: [e for e in graph.edges.values() if e["type"] == rel_type]
