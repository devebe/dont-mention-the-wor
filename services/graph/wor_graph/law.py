"""The law layer: structure, cross-references and definitions, read from the WOR XML (layer: source).
Input: data/raw/<bwb_id>/current.json, per docs/contracts/ingest-to-graph.md."""

from __future__ import annotations

import json
import re
from pathlib import Path

from defusedxml import ElementTree as ET

from .graph import Graph

SKIP_IN_TEXT = {"meta-data", "kop", "lidnr", "li.nr", "redactie"}
_BWB = re.compile(r"BWBR\d{7}")
_ARTICLE_PATH = re.compile(r"/Artikel(?P<article>\d+[a-z]*)$")
_CHAPTER_PATH = re.compile(r"^/Hoofdstuk(?P<chapter>[IVXLC]+[A-Z]?)$")
METHOD_STRUCTURE = "bwb:structure"


def text_of(element) -> str:
    """Readable text of an element, without bookkeeping (metadata, headings, numbering)."""
    parts: list[str] = []

    def walk(e):
        if e.tag in SKIP_IN_TEXT:
            if e.tail:
                parts.append(e.tail)
            return
        if e.text:
            parts.append(e.text)
        for child in e:
            walk(child)
        if e.tail and e is not element:
            parts.append(e.tail)

    walk(element)
    return " ".join("".join(parts).split())


def _clean_number(text: str | None) -> str:
    return (text or "").strip().rstrip(".").replace("°", "").strip()


def article_id(number: str) -> str:
    return f"wor:art:{number}"


def load_current(raw_dir: Path, bwb_id: str) -> tuple[dict, Path]:
    law_dir = raw_dir / bwb_id
    pointer = json.loads((law_dir / "current.json").read_text(encoding="utf-8"))
    metadata = json.loads((law_dir / pointer["metadata"]).read_text(encoding="utf-8"))
    return metadata, law_dir / pointer["xml"]


class LawBuilder:
    def __init__(self, graph: Graph, metadata: dict):
        self.graph = graph
        self.metadata = metadata
        self.version = metadata["version_id"]
        self.source = f"{metadata['bwb_id']}/{self.version}"
        self.unresolved: list[dict] = []
        self._pending_refs: list[tuple] = []

    def edge(self, rel_type, source, target, locator, quote="", **props):
        self.graph.add_edge(
            rel_type, source, target, layer="source", method=props.pop("method", METHOD_STRUCTURE),
            evidence_source=self.source, evidence_locator=locator, evidence_quote=quote, **props,
        )

    # ------------------------------------------------------------ build

    def build(self, xml_path: Path) -> None:
        root = ET.parse(xml_path).getroot()
        if root.get("bwb-id") != self.metadata["bwb_id"]:
            raise ValueError(f"{xml_path} is not {self.metadata['bwb_id']}")
        self.graph.law_version = self.version
        law = self.graph.add_node(
            "wor", "Law", bwb_id=self.metadata["bwb_id"], title=self.metadata["title"],
            version_id=self.version, valid_from=self.metadata["valid_from"],
            source_url=self.metadata["source_url"],
        )
        self._walk(root, law, law)
        self._resolve_references()

    def _walk(self, element, container: str, provision: str | None) -> None:
        for child in element:
            tag = child.tag
            if tag == "hoofdstuk":
                node = self._chapter(child, container)
                self._walk(child, node, None)
            elif tag == "artikel":
                node = self._article(child, container)
                self._walk(child, node, node)
            elif tag == "lid":
                node = self._paragraph(child, container)
                self._walk(child, node, node)
            elif tag == "li":
                node = self._item(child, container)
                self._walk(child, node, node)
            elif tag == "intref" and provision:
                self._pending_refs.append(("intref", provision, child))
            elif tag == "extref" and provision:
                self._pending_refs.append(("extref", provision, child))
            elif tag != "meta-data":
                self._walk(child, container, provision)

    def _chapter(self, e, parent) -> str:
        path = e.get("bwb-ng-variabel-deel") or ""
        match = _CHAPTER_PATH.match(path)
        number = match["chapter"] if match else _clean_number(e.findtext("kop/nr"))
        node = self.graph.add_node(
            f"wor:h:{number}", "Chapter", number=number,
            title=" ".join((e.findtext("kop/titel") or "").split()), status=e.get("status"), path=path,
        )
        self.edge("CONTAINS", parent, node, path)
        return node

    def _article(self, e, parent) -> str:
        number = _clean_number(e.findtext("kop/nr"))
        status = e.get("status")
        node = self.graph.add_node(
            article_id(number), "Article", number=number, status=status,
            repealed=status == "vervallen", text="" if status == "vervallen" else text_of(e),
            in_force_since=e.get("inwerking"), changed_by=e.get("bron"),
            path=e.get("bwb-ng-variabel-deel"),
        )
        self.edge("CONTAINS", parent, node, e.get("bwb-ng-variabel-deel") or node)
        return node

    def _paragraph(self, e, parent) -> str:
        number = _clean_number(e.findtext("lidnr"))
        node = self.graph.add_node(
            f"{parent}:lid:{number}", "Paragraph", number=number, text=text_of(e),
            path=e.get("bwb-ng-variabel-deel"),
        )
        self.edge("CONTAINS", parent, node, e.get("bwb-ng-variabel-deel") or node)
        return node

    def _item(self, e, parent) -> str:
        letter = _clean_number(e.findtext("li.nr"))
        separator = ":onder:" if ":onder:" not in parent else ":"
        node = self.graph.add_node(f"{parent}{separator}{letter}", "Item", letter=letter, text=text_of(e))
        self.edge("CONTAINS", parent, node, node.removeprefix("wor:"))
        if parent == "wor:art:1:lid:1":
            self._definition(node, self.graph.nodes[node]["text"])
        return node

    def _definition(self, item: str, text: str) -> None:
        term, sep, definition = text.partition(":")
        if not sep or len(term) > 40:
            return
        term = term.strip()
        node = self.graph.add_node(f"term:{term.lower()}", "Term", term=term, definition=definition.strip(" ;."))
        self.edge("DEFINES", item, node, item.removeprefix("wor:"), quote=text, method="bwb:art1-definitions")

    # ------------------------------------------------------------ references (after all nodes exist)

    def _resolve_references(self) -> None:
        for kind, provision, e in self._pending_refs:
            quote = text_of(e)
            locator = provision.removeprefix("wor:")
            if kind == "intref":
                target = self._internal_target(e.get("bwb-ng-variabel-deel") or "")
                if target and self.graph.has(target):
                    self.edge("REFERS_TO", provision, target, locator, quote, method="bwb:intref")
                else:
                    self.unresolved.append({"from": provision, "path": e.get("bwb-ng-variabel-deel"), "quote": quote})
            else:
                doc = e.get("doc") or ""
                bwb = _BWB.search(doc)
                target_id = f"bwb:{bwb.group(0)}" if bwb else f"ext:{doc}"
                article = re.search(r"[&?]artikel=([^&]+)", doc)
                self.graph.add_node(target_id, "ExternalLaw", bwb_id=bwb.group(0) if bwb else None, reference=doc)
                self.edge("REFERS_TO_LAW", provision, target_id, locator, quote, method="bwb:extref",
                          article=article.group(1) if article else None)

    @staticmethod
    def _internal_target(path: str) -> str | None:
        if match := _ARTICLE_PATH.search(path):
            return article_id(match["article"])
        if match := _CHAPTER_PATH.match(path):
            return f"wor:h:{match['chapter']}"
        return None
