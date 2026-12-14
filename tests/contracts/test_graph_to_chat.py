"""graph-to-chat: the graph the builder actually produces has what the chat relies on
(docs/contracts/graph-to-chat.md)."""

import json
import re
import shutil
from pathlib import Path

import pytest

from caselaw_ingest import config as caselaw_config
from caselaw_ingest import extract, parse
from chat_index.passages import passages
from wor_graph.build import build

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    """The real current WOR plus the fixture rulings, as in tests/graph/conftest.py."""
    work = tmp_path_factory.mktemp("graph")
    caselaw, raw = work / "caselaw", work / "raw"
    caselaw.mkdir()
    raw.mkdir()
    config = caselaw_config.load(environ={})
    lines = []
    for xml in sorted((ROOT / "tests" / "caselaw" / "fixtures").glob("ECLI_*.xml")):
        shutil.copy(xml, raw / xml.name)
        ruling = parse.parse(xml.read_bytes())
        lines.append(json.dumps(extract.build_record(ruling, extract.relevance(ruling, config)[1])))
    (caselaw / "rulings.jsonl").write_text("\n".join(lines) + "\n")
    return build(ROOT / "data" / "raw", caselaw, raw)

ID_PATTERNS = {
    "Law": r"wor",
    "Chapter": r"wor:h:[IVXLC]+[A-Z]?",
    "Article": r"wor:art:\d+[a-z]*",
    "Paragraph": r"wor:art:\d+[a-z]*:lid:[0-9a-z]+",
    "Item": r"wor:art:\d+[a-z]*(:lid:[0-9a-z]+)?:onder:[^:]+(:[^:]+)*",
    "Term": r"term:.+",
    "Ruling": r"ecli:ECLI:NL:[A-Z]{2,7}:\d{4}:[A-Z0-9]+",
    "Conclusie": r"ecli:ECLI:NL:[A-Z]{2,7}:\d{4}:[A-Z0-9]+",
    "RulingPassage": r"ecli:ECLI:NL:[A-Z]{2,7}:\d{4}:[A-Z0-9]+:p:[1-9]\d*",
}
TEXT_PROPERTY = {"Article": "text", "Paragraph": "text", "Item": "text", "Term": "definition",
                 "Chapter": "title", "Ruling": "summary",
                 "RulingPassage": "text"}


def test_ids_follow_the_contract(built):
    graph, _ = built
    for node in graph.nodes.values():
        pattern = ID_PATTERNS.get(node["label"])
        if pattern:
            assert re.fullmatch(pattern, node["id"]), node["id"]


def test_nodes_carry_the_text_the_chat_shows(built):
    graph, _ = built
    for node in graph.nodes.values():
        prop = TEXT_PROPERTY.get(node["label"])
        if prop and not node.get("stub") and not node.get("repealed"):
            assert isinstance(node.get(prop), str), (node["id"], prop)


def test_relationships_carry_review_and_layer(built):
    graph, _ = built
    for edge in graph.edges.values():
        assert edge["layer"] in {"source", "pattern", "interpretation", "reviewer"}
        assert edge["review"] in {"not-required", "unreviewed", "accepted", "rejected", "needs-discussion"}


def test_the_index_covers_law_and_rulings(built):
    graph, _ = built
    labels = {p.label for p in passages(list(graph.nodes.values()))}
    assert {"Article", "Paragraph", "Ruling", "RulingPassage"} <= labels


def test_passages_belong_to_a_ruling_in_the_collection(built):
    graph, _ = built
    incoming = {}
    for edge in graph.edges.values():
        if edge["type"] == "HAS_PASSAGE":
            incoming.setdefault(edge["to"], []).append(edge["from"])
    for node in graph.nodes.values():
        if node["label"] == "RulingPassage":
            (ruling,) = incoming[node["id"]]
            assert graph.nodes[ruling].get("in_collection") is True
            assert node["section"] in {"facts", "proceedings", "positions", "reasoning", "decision", "other"}
            assert isinstance(node["numbers"], list) and node["url"].startswith("https://")
