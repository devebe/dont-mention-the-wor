"""Load data/graph/ into Neo4j, replacing what is there. The files are the build output; Neo4j is
where the chat (and people, via the Neo4j browser) query it."""

from __future__ import annotations

import logging
import os
from collections import defaultdict
from pathlib import Path

import certifi
from neo4j import GraphDatabase, TrustCustomCAs

from .graph import Vocabulary

log = logging.getLogger(__name__)
BATCH = 1000
ENV_KEYS = ("NEO4J_URI", "NEO4J_USERNAME", "NEO4J_PASSWORD", "NEO4J_DATABASE")


class ConfigError(RuntimeError):
    pass


def read_env_file(path: Path = Path(".env")) -> dict[str, str]:
    """KEY=value lines (the format of Aura's credentials file). Never overrides real env vars."""
    values: dict[str, str] = {}
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            key, sep, value = line.strip().partition("=")
            if sep and not key.startswith("#"):
                values[key.strip()] = value.strip()
    return values


def connection_settings(environ=None, env_file: Path = Path(".env")) -> dict[str, str | None]:
    environ = os.environ if environ is None else environ
    file_values = read_env_file(env_file)
    settings = {key: environ.get(key) or file_values.get(key) for key in ENV_KEYS}
    missing = [k for k in ENV_KEYS[:3] if not settings[k]]
    if missing:
        raise ConfigError(f"missing {', '.join(missing)} (set them as environment variables or in .env)")
    return settings


def open_driver(settings: dict):
    """Aura uses neo4j+s://. We check its certificate against certifi's up-to-date CA list, because
    some systems' built-in lists lack the root CA that Aura's certificate chains to."""
    uri = settings["NEO4J_URI"]
    scheme, sep, rest = uri.partition("://")
    auth = (settings["NEO4J_USERNAME"], settings["NEO4J_PASSWORD"])
    if scheme.endswith("+s"):
        return GraphDatabase.driver(f"{scheme[:-2]}://{rest}", auth=auth, encrypted=True,
                                    trusted_certificates=TrustCustomCAs(certifi.where()))
    return GraphDatabase.driver(uri, auth=auth)


def _neo4j_value(value):
    if isinstance(value, (list, tuple)):
        return [v for v in value if v is not None]
    return value


def _props(row: dict, skip: set[str]) -> dict:
    return {k: _neo4j_value(v) for k, v in row.items() if k not in skip and v is not None}


def load(driver, nodes: list[dict], edges: list[dict], report: dict, database: str | None = None) -> dict:
    vocabulary = Vocabulary.load()
    run = lambda query, **params: driver.execute_query(query, params, database_=database)  # noqa: E731

    run("CREATE CONSTRAINT node_id IF NOT EXISTS FOR (n:Node) REQUIRE n.id IS UNIQUE")
    while True:  # wipe in batches: Aura Free has limited memory per transaction
        records, _, _ = run("MATCH (n) WITH n LIMIT 10000 DETACH DELETE n RETURN count(*) AS deleted")
        if not records or records[0]["deleted"] == 0:
            break

    by_label: dict[str, list] = defaultdict(list)
    for node in nodes:
        if node["label"] not in vocabulary.labels:  # labels are interpolated below: allow only known ones
            raise ValueError(f"unknown label {node['label']!r}")
        by_label[node["label"]].append({"id": node["id"], "props": _props(node, {"label"})})
    for label, rows in by_label.items():
        for i in range(0, len(rows), BATCH):
            run(f"UNWIND $rows AS row CREATE (n:Node:`{label}`) SET n = row.props", rows=rows[i : i + BATCH])

    by_type: dict[str, list] = defaultdict(list)
    for edge in edges:
        if edge["type"] not in vocabulary.relationships:
            raise ValueError(f"unknown relationship {edge['type']!r}")
        by_type[edge["type"]].append({"from": edge["from"], "to": edge["to"],
                                      "props": _props(edge, {"type", "from", "to"})})
    for rel_type, rows in by_type.items():
        for i in range(0, len(rows), BATCH):
            run(
                "UNWIND $rows AS row MATCH (a:Node {id: row.from}), (b:Node {id: row.to}) "
                f"CREATE (a)-[r:`{rel_type}`]->(b) SET r = row.props",
                rows=rows[i : i + BATCH],
            )

    meta = {k: v for k, v in report.items() if isinstance(v, (str, int, float))}
    run("CREATE (b:GraphBuild) SET b = $meta", meta=meta)

    records, _, _ = run("MATCH (n:Node) RETURN count(n) AS nodes")
    loaded_nodes = records[0]["nodes"]
    records, _, _ = run("MATCH (:Node)-[r]->(:Node) RETURN count(r) AS edges")
    loaded_edges = records[0]["edges"]
    if loaded_nodes != len(nodes) or loaded_edges != len(edges):
        raise RuntimeError(f"loaded {loaded_nodes}/{len(nodes)} nodes, {loaded_edges}/{len(edges)} relationships")
    return {"nodes": loaded_nodes, "relationships": loaded_edges}
