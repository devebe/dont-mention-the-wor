"""Which graph nodes get a vector, and with what text. Input: data/graph/nodes.jsonl
(docs/contracts/graph-to-chat.md). Pure functions, no network."""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path

MAX_CHARS = 4000  # well within the embedding model's input limit; long articles are also split into leden
MAX_ID_BYTES = 64  # Vectorize limit on vector ids

# Labels whose nodes carry text worth finding. Structure-only nodes (Law, Court, Party, ExternalLaw)
# are reached through the graph instead.
INDEXED = {
    "Article", "Paragraph", "Item", "Chapter", "Term", "Ruling", "Conclusie", "RulingPassage",
    "Topic", "LegalQuestion", "Holding", "Opinion",
}


@dataclass(frozen=True)
class Passage:
    vector_id: str
    node_id: str
    label: str
    text: str

    def fingerprint(self, model: str) -> str:
        return hashlib.sha256(f"{model}\n{self.text}".encode()).hexdigest()[:16]

    def metadata(self) -> dict:
        return {"node_id": self.node_id, "label": self.label}


def vector_id(node_id: str) -> str:
    if len(node_id.encode()) <= MAX_ID_BYTES:
        return node_id
    return "sha1:" + hashlib.sha1(node_id.encode()).hexdigest()


def citation(node: dict) -> str:
    """Same citation the chat shows (services/chat/worker/src/context.ts), so a question that names
    an article ("artikel 27 lid 1") lands near that article."""
    node_id = node["id"]
    if node_id.startswith("wor:art:"):
        parts = node_id.removeprefix("wor:art:").split(":")
        words = [f"artikel {parts[0]}"]
        i = 1
        while i < len(parts):
            if parts[i] in ("lid", "onder") and i + 1 < len(parts):
                words.append(f"{parts[i]} {parts[i + 1]}")
                i += 2
            else:
                words.append(f"{parts[i]}°")
                i += 1
        return " ".join(words) + " WOR"
    if node_id.startswith("wor:h:"):
        return f"hoofdstuk {node_id.removeprefix('wor:h:')} WOR"
    if node_id.startswith("ecli:"):
        ecli = node_id.removeprefix("ecli:").split(":p:")[0]
        numbers = node.get("numbers") or []
        if node.get("label") == "RulingPassage" and numbers:
            span = numbers[0] if len(numbers) == 1 else f"{numbers[0]}–{numbers[-1]}"
            return f"{ecli}, r.o. {span}"
        return ecli
    return ""


SECTION_WORDS = {  # the section of a ruling a passage comes from, in the words of a Dutch ruling
    "facts": "feiten", "proceedings": "procesverloop", "positions": "standpunten van partijen",
    "reasoning": "beoordeling", "decision": "beslissing", "other": "",
}


def passage_text(node: dict) -> str:
    def s(key: str) -> str:
        value = node.get(key)
        return " ".join(value.split()) if isinstance(value, str) else ""

    label = node["label"]
    if label == "Term":
        body = f"Begrip \"{s('term')}\" (artikel 1 WOR): {s('definition')}"
    elif label == "Chapter":
        body = f"{citation(node)}: {s('title')}" if s("title") else ""
    elif label in ("Ruling", "Conclusie"):
        kind = "Conclusie A-G" if label == "Conclusie" else "Uitspraak"
        header = ", ".join(x for x in (s("court"), s("decision_date"), citation(node)) if x)
        body = f"{kind} {header}: {s('summary')}" if s("summary") else ""
    elif label == "RulingPassage":
        header = ", ".join(x for x in (s("court"), s("decision_date"), citation(node)) if x)
        section = SECTION_WORDS.get(s("section"), "") or s("section_title")
        body = f"Uitspraak {header} ({section}): {s('text')}" if section else f"Uitspraak {header}: {s('text')}"
        body = body if s("text") else ""
    elif label in ("Article", "Paragraph", "Item"):
        body = f"{citation(node)}: {s('text')}" if s("text") else ""
    else:  # interpretation nodes: their `text` (graph-to-chat contract)
        body = s("text")
    return body[:MAX_CHARS]


def passages(nodes: list[dict]) -> list[Passage]:
    out: list[Passage] = []
    for node in nodes:
        if node.get("label") not in INDEXED or node.get("stub") or node.get("repealed"):
            continue
        text = passage_text(node)
        if text:
            out.append(Passage(vector_id(node["id"]), node["id"], node["label"], text))
    ids = [p.vector_id for p in out]
    if len(ids) != len(set(ids)):
        raise ValueError("two nodes map to the same vector id")
    return out


def read_nodes(graph_dir: Path) -> list[dict]:
    path = graph_dir / "nodes.jsonl"
    if not path.exists():
        raise FileNotFoundError(f"{path} not found: build the graph first (uv run wor-graph build)")
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
