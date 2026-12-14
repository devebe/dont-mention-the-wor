"""The case-law layer: rulings, courts, parties, citations and instance links.
Input: data/caselaw/rulings.jsonl + data/raw/rechtspraak/, per docs/contracts/caselaw-to-graph.md."""

from __future__ import annotations

import re
from pathlib import Path

from defusedxml import ElementTree as ET

from caselaw_ingest import extract, parse
from caselaw_ingest.store import raw_filename

from . import passages
from .graph import Graph
from .law import article_id

_ECLI = re.compile(r"ECLI:NL:[A-Z]{2,7}:\d{4}:[A-Z0-9]+")
NS = {
    "rdf": "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
    "dcterms": "http://purl.org/dc/terms/",
    "psi": "http://psi.rechtspraak.nl/",
    "ecli": "https://e-justice.europa.eu/ecli",
}
PSI = "{http://psi.rechtspraak.nl/}"
ECLI_ATTR = "{https://e-justice.europa.eu/ecli}resourceIdentifier"


def ruling_id(ecli: str) -> str:
    return f"ecli:{ecli}"


def court_code(ecli: str) -> str:
    return ecli.split(":")[2]


def label_for(ecli: str, document_type: str | None = None) -> str:
    if document_type:
        return "Conclusie" if document_type.lower().startswith("conclusie") else "Ruling"
    return "Conclusie" if court_code(ecli) == "PHR" else "Ruling"


def _fragment(uri: str | None) -> str | None:
    return uri.rsplit("#", 1)[-1].rsplit("/", 1)[-1] if uri else None


class RulingsBuilder:
    def __init__(self, graph: Graph):
        self.graph = graph
        self.dangling_articles: list[dict] = []

    def _ruling_node(self, ecli: str, **props) -> str:
        label = label_for(ecli, props.get("document_type"))
        return self.graph.add_node(ruling_id(ecli), label, ecli=ecli, court_code=court_code(ecli), **props)

    def _stub(self, ecli: str) -> str:
        """A ruling we only know from a reference; filled in if it is in the collection."""
        return self._ruling_node(ecli, stub=True, in_collection=False,
                                 url=extract.DEEPLINK + ecli)

    def build(self, records: list[dict], raw_dir: Path) -> None:
        for record in records:  # nodes first, so references between them resolve to full nodes
            self._ruling_node(
                record["ecli"], in_collection=True,
                document_type=record["document_type"], court=record["court"],
                decision_date=record["decision_date"], publication_date=record["publication_date"],
                case_number=record["case_number"], procedures=record["procedures"],
                legal_areas=record["legal_areas"], summary=record["summary"], url=record["url"],
                wor_articles=record["wor_articles"], parties_confidence=record["parties_confidence"],
                source_modified=record["source_modified"], cites_wor=bool(record["wor_articles"]),
            )
        for record in records:
            raw = (raw_dir / raw_filename(record["ecli"])).read_bytes()
            self._facts(record, raw)

    def _facts(self, record: dict, raw: bytes) -> None:
        ecli = record["ecli"]
        node = ruling_id(ecli)
        evidence = {"evidence_source": ecli, "law_version": None}

        court = self.graph.add_node(f"court:{record['court_code']}", "Court",
                                    code=record["court_code"], name=record["court"])
        self.graph.add_edge("DECIDED_BY", node, court, layer="source", method="rechtspraak:dcterms:creator",
                            evidence_locator="metadata", evidence_quote=record["court"], **evidence)

        for index, party in enumerate(record["parties"]):
            party_node = self.graph.add_node(f"party:{ecli}:{index + 1}", "Party",
                                             name=party["name"], kind=party["kind"])
            self.graph.add_edge("PARTY_TO", party_node, node, layer="pattern",
                                method="caselaw_ingest.extract.parties@1", evidence_locator="header",
                                evidence_quote=party["name"],
                                extraction_confidence=party["confidence"], role=party["role"], **evidence)

        ruling = parse.parse(raw)
        for article, quote in extract.wor_article_mentions(ruling.full_text):
            target = article_id(article)
            if self.graph.has(target):
                self.graph.add_edge("CITES_PROVISION", node, target, layer="pattern",
                                    method="caselaw_ingest.extract.wor_article_mentions@1",
                                    evidence_locator="text", evidence_quote=quote,
                                    evidence_source=ecli, law_version=self.graph.law_version)
            else:
                self.dangling_articles.append({"ecli": ecli, "article": article, "quote": quote})

        for match in _ECLI.finditer(ruling.body_text):
            cited = match.group(0)
            if cited != ecli:
                start = max(0, match.start() - 80)
                self.graph.add_edge("CITES_RULING", node, self._stub(cited), layer="source",
                                    method="regex:ecli-in-text", evidence_locator="text",
                                    evidence_quote=ruling.body_text[start : match.end() + 20], **evidence)

        self._passages(record, node, raw)
        self._relations(ecli, node, raw, record["document_type"])

    def _passages(self, record: dict, node: str, raw: bytes) -> None:
        """The full text in passages (ADR 0015), each linked to the WOR articles it cites."""
        ecli = record["ecli"]
        for ordinal, passage in enumerate(passages.split(raw), start=1):
            passage_node = self.graph.add_node(
                f"{node}:p:{ordinal}", "RulingPassage", ecli=ecli, ordinal=ordinal,
                section=passage.section, section_title=passage.section_title, numbers=passage.numbers,
                text=passage.text, court=record["court"], decision_date=record["decision_date"],
                url=record["url"], cites_wor=bool(record["wor_articles"]),
            )
            locator = f"passage {ordinal}" + (f", r.o. {passage.numbers[0]}" if passage.numbers else "")
            self.graph.add_edge("HAS_PASSAGE", node, passage_node, layer="source",
                                method="wor_graph.passages.split@1", evidence_source=ecli,
                                evidence_locator=locator, evidence_quote=passage.text[:120], law_version=None)
            for article, quote in extract.wor_article_mentions(passage.text):
                target = article_id(article)
                if self.graph.has(target):
                    self.graph.add_edge("CITES_PROVISION", passage_node, target, layer="pattern",
                                        method="caselaw_ingest.extract.wor_article_mentions@1",
                                        evidence_locator=locator, evidence_quote=quote,
                                        evidence_source=ecli, law_version=self.graph.law_version)

    def _relations(self, ecli: str, node: str, raw: bytes, document_type: str) -> None:
        """Formal relations from the metadata: earlier/later instance with outcome, and AG opinions."""
        meta = ET.fromstring(raw).find("rdf:RDF/rdf:Description", NS)
        for relation in meta.findall("dcterms:relation", NS) if meta is not None else []:
            other = relation.get(ECLI_ATTR)
            if not other or not _ECLI.fullmatch(other):
                continue
            kind = _fragment(relation.get(f"{PSI}type"))
            instance = _fragment(relation.get(f"{PSI}aanleg"))
            outcome = _fragment(relation.get(f"{PSI}gevolg"))
            other_node = self._stub(other)
            props = dict(layer="source", method="rechtspraak:dcterms:relation", evidence_source=ecli,
                         evidence_locator="metadata", evidence_quote=" ".join((relation.text or "").split()),
                         law_version=None, outcome=outcome)
            this_label = self.graph.nodes[node]["label"]
            other_label = self.graph.nodes[other_node]["label"]

            if kind == "conclusie" or "Conclusie" in (this_label, other_label):
                ruling_end, opinion_end = (node, other_node) if this_label == "Ruling" else (other_node, node)
                if self.graph.nodes[ruling_end]["label"] == "Ruling" and self.graph.nodes[opinion_end]["label"] == "Conclusie":
                    self.graph.add_edge("HAS_AG_OPINION", ruling_end, opinion_end, **props)
            elif instance == "eerdereAanleg":  # the other ruling is the earlier instance of this one
                self.graph.add_edge("LATER_INSTANCE_OF", node, other_node, instance_type=kind, **props)
            elif instance == "latereAanleg":  # the other ruling reviewed this one
                self.graph.add_edge("LATER_INSTANCE_OF", other_node, node, instance_type=kind, **props)
