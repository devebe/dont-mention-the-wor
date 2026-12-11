"""Command line: `wor-graph build [--load]` and `wor-graph load`. See docs/explainers/wor-graph.md."""

from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

from .build import build
from .graph import ModelViolation, read_jsonl

log = logging.getLogger("wor_graph")


def _load(folder: Path) -> int:
    from neo4j.exceptions import AuthError, ServiceUnavailable

    from . import neo4j_load

    try:
        settings = neo4j_load.connection_settings()
        with neo4j_load.open_driver(settings) as driver:
            driver.verify_connectivity()
            report = json.loads((folder / "report.json").read_text(encoding="utf-8"))
            counts = neo4j_load.load(
                driver, read_jsonl(folder / "nodes.jsonl"), read_jsonl(folder / "edges.jsonl"),
                report, settings.get("NEO4J_DATABASE"),
            )
    except neo4j_load.ConfigError as error:
        log.error("%s", error)
        return 1
    except AuthError:
        log.error("Neo4j rejected the username/password (check NEO4J_USERNAME and NEO4J_PASSWORD)")
        return 1
    except ServiceUnavailable as error:
        log.error("cannot reach Neo4j: %s. An Aura Free instance may be paused: resume it in "
                  "console.neo4j.io", error)
        return 1
    log.info("loaded into Neo4j: %(nodes)d nodes, %(relationships)d relationships", counts)
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="wor-graph", description=__doc__)
    parser.add_argument("--graph-dir", type=Path, default=Path("data/graph"))
    commands = parser.add_subparsers(dest="command", required=True)
    build_cmd = commands.add_parser("build", help="build the graph files from data/raw and data/caselaw")
    build_cmd.add_argument("--raw-dir", type=Path, default=Path("data/raw"))
    build_cmd.add_argument("--caselaw-dir", type=Path, default=Path("data/caselaw"))
    build_cmd.add_argument("--rulings-raw-dir", type=Path, default=Path("data/raw/rechtspraak"))
    build_cmd.add_argument("--load", action="store_true", help="also load the result into Neo4j")
    commands.add_parser("load", help="load the graph files into Neo4j (replaces its contents)")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    logging.getLogger("neo4j").setLevel(logging.WARNING)

    if args.command == "build":
        try:
            graph, extra = build(args.raw_dir, args.caselaw_dir, args.rulings_raw_dir)
        except ModelViolation as error:
            log.error("the data does not fit the relationship model: %s", error)
            return 1
        graph.write(args.graph_dir, extra)
        report = graph.report()
        log.info("nodes: %s", report["nodes"])
        log.info("relationships: %s", report["relationships"])
        log.info("unresolved law references: %d; citations to articles not in current law: %d",
                 len(extra["unresolved_law_references"]), len(extra["citations_to_articles_not_in_current_law"]))
        if not args.load:
            return 0
    return _load(args.graph_dir)


if __name__ == "__main__":
    sys.exit(main())
