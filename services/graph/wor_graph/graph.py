"""In-memory graph that only accepts what the vocabulary (the relationship model) allows."""

from __future__ import annotations

import json
import tomllib
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

VOCABULARY_PATH = Path(__file__).resolve().parents[1] / "vocabulary.toml"
LAYERS = {"source", "pattern", "interpretation", "reviewer"}
CONFIDENCE = {"high", "medium", "low"}
EVIDENCE_KINDS = {"stated", "inferred"}


class ModelViolation(ValueError):
    """Raised when something does not fit docs/domain/relationship-model.md."""


@dataclass(frozen=True)
class Vocabulary:
    model_version: str
    labels: frozenset[str]
    relationships: dict[str, dict]

    @classmethod
    def load(cls, path: Path = VOCABULARY_PATH) -> "Vocabulary":
        data = tomllib.loads(path.read_text(encoding="utf-8"))
        return cls(data["model_version"], frozenset(data["nodes"]), data["relationships"])


@dataclass
class Graph:
    vocabulary: Vocabulary
    law_version: str | None = None
    nodes: dict[str, dict] = field(default_factory=dict)
    edges: dict[tuple[str, str, str], dict] = field(default_factory=dict)

    # ------------------------------------------------------------ nodes

    def add_node(self, node_id: str, label: str, **props) -> str:
        if label not in self.vocabulary.labels:
            raise ModelViolation(f"unknown node label {label!r}")
        existing = self.nodes.get(node_id)
        if existing:
            if existing["label"] != label:
                raise ModelViolation(f"{node_id} is a {existing['label']}, not a {label}")
            # a full node replaces a stub; a stub never overwrites a full node
            if existing.get("stub") and not props.get("stub"):
                existing.update(props)
                existing.pop("stub", None)
            return node_id
        self.nodes[node_id] = {"id": node_id, "label": label, **props}
        return node_id

    def has(self, node_id: str) -> bool:
        return node_id in self.nodes

    # ------------------------------------------------------------ edges

    def add_edge(
        self,
        rel_type: str,
        source: str,
        target: str,
        *,
        layer: str,
        method: str,
        evidence_source: str,
        evidence_locator: str,
        evidence_quote: str = "",
        evidence_kind: str = "stated",
        extraction_confidence: str = "high",
        law_version: str | None = None,
        **props,
    ) -> None:
        spec = self.vocabulary.relationships.get(rel_type)
        if spec is None:
            raise ModelViolation(f"unknown relationship {rel_type!r}")
        if not spec.get("implemented"):
            raise ModelViolation(f"{rel_type} is defined but not implemented yet")
        for end, node_id, allowed in (("from", source, spec["from"]), ("to", target, spec["to"])):
            node = self.nodes.get(node_id)
            if node is None:
                raise ModelViolation(f"{rel_type}: {end} node {node_id!r} does not exist")
            if node["label"] not in allowed:
                raise ModelViolation(f"{rel_type}: {end} must be one of {allowed}, not {node['label']}")
        if layer not in LAYERS or layer not in spec["layers"]:
            raise ModelViolation(f"{rel_type}: layer {layer!r} not allowed (allowed: {spec['layers']})")
        if extraction_confidence not in CONFIDENCE:
            raise ModelViolation(f"{rel_type}: confidence {extraction_confidence!r}")
        if evidence_kind not in EVIDENCE_KINDS:
            raise ModelViolation(f"{rel_type}: evidence kind {evidence_kind!r}")
        if not (method and evidence_source and evidence_locator):
            raise ModelViolation(f"{rel_type} {source}->{target}: method and evidence are required")

        key = (rel_type, source, target)
        if key in self.edges:
            self.edges[key]["occurrences"] += 1  # same fact found again: count, keep first evidence
            return
        self.edges[key] = {
            "type": rel_type,
            "from": source,
            "to": target,
            "layer": layer,
            "method": method,
            "evidence_source": evidence_source,
            "evidence_locator": evidence_locator,
            "evidence_quote": " ".join(evidence_quote.split())[:500],
            "evidence_kind": evidence_kind,
            "extraction_confidence": extraction_confidence,
            "review": _initial_review(spec["review"], extraction_confidence),
            "law_version": law_version or self.law_version,
            "occurrences": 1,
            **props,
        }

    # ------------------------------------------------------------ output

    def report(self) -> dict:
        return {
            "model_version": self.vocabulary.model_version,
            "law_version": self.law_version,
            "nodes": dict(sorted(Counter(n["label"] for n in self.nodes.values()).items())),
            "stub_nodes": sum(1 for n in self.nodes.values() if n.get("stub")),
            "relationships": dict(sorted(Counter(e["type"] for e in self.edges.values()).items())),
            "by_layer": dict(sorted(Counter(e["layer"] for e in self.edges.values()).items())),
            "by_review": dict(sorted(Counter(e["review"] for e in self.edges.values()).items())),
        }

    def write(self, folder: Path, extra_report: dict | None = None) -> None:
        folder.mkdir(parents=True, exist_ok=True)
        nodes = sorted(self.nodes.values(), key=lambda n: n["id"])
        edges = sorted(self.edges.values(), key=lambda e: (e["type"], e["from"], e["to"]))
        _write_jsonl(folder / "nodes.jsonl", nodes)
        _write_jsonl(folder / "edges.jsonl", edges)
        report = {**self.report(), **(extra_report or {})}
        (folder / "report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def _initial_review(policy: str, confidence: str) -> str:
    if policy == "not-required":
        return "not-required"
    if policy == "if-low-confidence":
        return "unreviewed" if confidence == "low" else "not-required"
    return "unreviewed"


def _write_jsonl(path: Path, rows: list[dict]) -> None:
    text = "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows)
    path.write_text(text, encoding="utf-8")


def read_jsonl(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
