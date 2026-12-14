import pytest

from wor_graph.graph import Graph, ModelViolation, Vocabulary

HR = "ecli:ECLI:NL:HR:2023:1514"


def test_law_structure_matches_the_source(built):
    graph, _ = built
    counts = graph.report()["nodes"]
    assert counts["Chapter"] == 14 and counts["Article"] == 82
    assert counts["Paragraph"] == 206 and counts["Item"] == 99
    art27b = graph.nodes["wor:art:27:lid:1:onder:b"]
    assert art27b["text"] == "een arbeids- en rusttijdenregeling of een vakantieregeling;"


def test_repealed_articles_keep_status_but_no_noise(built):
    graph, _ = built
    art19 = graph.nodes["wor:art:19"]
    assert art19["repealed"] is True and art19["text"] == ""


def test_definitions(built, edges_of):
    graph, _ = built
    assert graph.nodes["term:ondernemer"]["definition"].startswith("de natuurlijke persoon of de rechtspersoon")
    assert {e["to"] for e in edges_of("DEFINES")} >= {"term:ondernemer", "term:onderneming", "term:bestuurder"}


def test_cross_references_are_source_facts_with_evidence(edges_of):
    refs = edges_of("REFERS_TO")
    assert len(refs) > 100
    first = next(e for e in refs if e["from"] == "wor:art:1:lid:1:onder:f")
    assert (first["to"], first["layer"], first["review"]) == ("wor:art:37", "source", "not-required")
    assert first["evidence_quote"] == "artikelen 37"


def test_ruling_facts(built, edges_of):
    graph, _ = built
    assert graph.nodes[HR]["label"] == "Ruling" and graph.nodes[HR]["in_collection"] is True
    cites = [e for e in edges_of("CITES_PROVISION") if e["from"] == HR]
    assert {e["to"] for e in cites} == {"wor:art:25", "wor:art:26"}
    assert all(e["layer"] == "pattern" and "WOR" in e["evidence_quote"] or "ondernemingsraden" in e["evidence_quote"] for e in cites)
    parties = [e for e in edges_of("PARTY_TO") if e["to"] == HR]
    assert {e["role"] for e in parties} == {"verzoeker in cassatie", "verweerder in cassatie"}
    assert graph.nodes[HR]["cites_wor"] is True


def test_ruling_passages(built, edges_of):
    """Full text in passages (ADR 0015): ids in reading order, one HAS_PASSAGE each, citations per passage."""
    graph, _ = built
    mine = sorted((e["to"] for e in edges_of("HAS_PASSAGE") if e["from"] == HR), key=lambda i: int(i.rsplit(":", 1)[1]))
    assert mine and mine == [f"{HR}:p:{n}" for n in range(1, len(mine) + 1)]
    passage_ids = {n["id"] for n in graph.nodes.values() if n["label"] == "RulingPassage"}
    assert passage_ids == {e["to"] for e in edges_of("HAS_PASSAGE")}
    first = graph.nodes[mine[0]]
    assert first["ecli"] == graph.nodes[HR]["ecli"] and first["url"] == graph.nodes[HR]["url"] and first["text"]
    cited = {e["to"] for e in edges_of("CITES_PROVISION") if e["from"] in mine}
    assert cited and cited <= {"wor:art:25", "wor:art:26"}


def test_instance_link_and_ag_opinion_from_metadata(built, edges_of):
    graph, _ = built
    instance = next(e for e in edges_of("LATER_INSTANCE_OF") if e["from"] == HR)
    assert instance["to"] == "ecli:ECLI:NL:GHAMS:2022:2581"
    assert instance["instance_type"] == "cassatie"
    assert instance["outcome"] == "(Gedeeltelijke) vernietiging en zelf afgedaan"
    opinion = next(e for e in edges_of("HAS_AG_OPINION") if e["from"] == HR)
    assert opinion["to"] == "ecli:ECLI:NL:PHR:2023:666" and opinion["outcome"] == "contrair"
    assert graph.nodes[opinion["to"]]["label"] == "Conclusie"
    assert graph.nodes[opinion["to"]]["stub"] is True  # known only by reference


def test_ruling_cites_ruling(edges_of):
    cited = {e["to"] for e in edges_of("CITES_RULING") if e["from"] == "ecli:ECLI:NL:RBMNE:2024:1726"}
    assert "ecli:ECLI:NL:RBMNE:2015:1348" in cited


def test_everything_in_layer_a_needs_no_review(built):
    graph, _ = built
    assert set(graph.report()["by_review"]) == {"not-required"}
    assert set(graph.report()["by_layer"]) == {"source", "pattern"}


@pytest.fixture
def tiny():
    graph = Graph(Vocabulary.load())
    graph.add_node("wor:art:1", "Article")
    graph.add_node("ecli:X", "Ruling")
    return graph


EVIDENCE = dict(evidence_source="s", evidence_locator="l")


def test_rejects_unknown_relationship(tiny):
    with pytest.raises(ModelViolation, match="unknown relationship"):
        tiny.add_edge("INSPIRED_BY", "ecli:X", "wor:art:1", layer="source", method="m", **EVIDENCE)


def test_rejects_not_yet_implemented(tiny):
    with pytest.raises(ModelViolation, match="not implemented"):
        tiny.add_edge("CONFLICTS_WITH", "ecli:X", "ecli:X", layer="reviewer", method="m", **EVIDENCE)


def test_rejects_wrong_endpoint_and_layer(tiny):
    with pytest.raises(ModelViolation, match="from must be"):
        tiny.add_edge("CITES_PROVISION", "wor:art:1", "wor:art:1", layer="pattern", method="m", **EVIDENCE)
    with pytest.raises(ModelViolation, match="layer"):
        tiny.add_edge("CITES_PROVISION", "ecli:X", "wor:art:1", layer="interpretation", method="m", **EVIDENCE)


def test_requires_evidence(tiny):
    with pytest.raises(ModelViolation, match="evidence"):
        tiny.add_edge("CITES_PROVISION", "ecli:X", "wor:art:1", layer="pattern", method="m",
                      evidence_source="s", evidence_locator="")


def test_low_confidence_party_needs_review(tiny):
    tiny.add_node("party:1", "Party")
    tiny.add_edge("PARTY_TO", "party:1", "ecli:X", layer="pattern", method="m",
                  extraction_confidence="low", **EVIDENCE)
    assert tiny.edges[("PARTY_TO", "party:1", "ecli:X")]["review"] == "unreviewed"


def test_vocabulary_matches_model_document():
    """Every relationship type in the vocabulary is described in the model document, and back."""
    import re
    from pathlib import Path

    doc = (Path(__file__).resolve().parents[2] / "docs" / "domain" / "relationship-model.md").read_text()
    in_doc = set(re.findall(r"^\| `([A-Z_]+)`", doc, re.M))
    in_doc |= {t for pair in re.findall(r"^\| `([A-Z_]+)` / `([A-Z_]+)`", doc, re.M) for t in pair}
    assert in_doc == set(Vocabulary.load().relationships)
