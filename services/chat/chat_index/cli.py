"""chat-index: keep the Vectorize index in step with the knowledge graph.

  chat-index build           write the passages to data/processed/chat-index/ (no network)
  chat-index push            embed new/changed passages, upsert them, delete vanished ones
  chat-index push --all      re-embed everything (e.g. after changing the embedding model)
  chat-index push --dry-run  only report what push would do
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

from .cloudflare import Client, CloudflareError, settings
from .passages import Passage, passages, read_nodes

log = logging.getLogger("chat_index")
MODEL = "@cf/baai/bge-m3"  # must match EMBEDDING_MODEL in services/chat/worker/wrangler.jsonc
EMBED_BATCH = 50
UPSERT_BATCH = 1000
DELETE_BATCH = 500


def plan(current: list[Passage], manifest: dict, model: str, everything: bool) -> tuple[list[Passage], list[str]]:
    """What to (re-)embed and what to delete, comparing with the last successful push."""
    known = manifest.get("vectors", {}) if manifest.get("model") == model and not everything else {}
    changed = [p for p in current if known.get(p.vector_id) != p.fingerprint(model)]
    present = {p.vector_id for p in current}
    gone = sorted(set(manifest.get("vectors", {})) - present)
    return changed, gone


def push(client: Client, index: str, current: list[Passage], manifest_path: Path, *, everything=False,
         dry_run=False, model=MODEL) -> dict:
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
    if not manifest:
        log.warning("no manifest from an earlier push: everything is embedded, and vectors of nodes that "
                    "no longer exist can't be found to delete (recreate the index if that matters)")
    changed, gone = plan(current, manifest, model, everything)
    counts = {"passages": len(current), "embed": len(changed), "delete": len(gone)}
    if dry_run:
        return counts

    vectors = dict(manifest.get("vectors", {})) if manifest.get("model") == model else {}
    dimensions = manifest.get("dimensions") if manifest.get("model") == model else None

    def save() -> None:  # after every batch, so progress survives an interrupted run
        _write_json(manifest_path, {"model": model, "index": index, "dimensions": dimensions, "vectors": vectors})


    pending: list[dict] = []
    for start in range(0, len(changed), EMBED_BATCH):
        batch = changed[start : start + EMBED_BATCH]
        for passage, values in zip(batch, client.embed(model, [p.text for p in batch])):
            if dimensions and len(values) != dimensions:
                raise CloudflareError(f"embedding has {len(values)} dimensions, the index {dimensions}")
            dimensions = len(values)
            pending.append({"id": passage.vector_id, "values": values, "metadata": passage.metadata(),
                            "_fingerprint": passage.fingerprint(model)})
        if len(pending) >= UPSERT_BATCH or start + EMBED_BATCH >= len(changed):
            client.upsert(index, [{k: v for k, v in p.items() if k != "_fingerprint"} for p in pending])
            vectors.update({p["id"]: p["_fingerprint"] for p in pending})
            save()
            log.info("upserted %d/%d", min(start + EMBED_BATCH, len(changed)), len(changed))
            pending = []

    for start in range(0, len(gone), DELETE_BATCH):
        batch = gone[start : start + DELETE_BATCH]
        client.delete(index, batch)
        for vector_id in batch:
            vectors.pop(vector_id, None)
        save()

    save()
    return counts


def _write_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    tmp.replace(path)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="chat-index", description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--graph-dir", type=Path, default=Path("data/graph"))
    parser.add_argument("--out-dir", type=Path, default=Path("data/processed/chat-index"))
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("build", help="write passages.jsonl, no network")
    push_cmd = commands.add_parser("push", help="embed and upload changed passages")
    push_cmd.add_argument("--all", action="store_true", help="re-embed every passage")
    push_cmd.add_argument("--dry-run", action="store_true", help="report what would change, upload nothing")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    try:
        current = passages(read_nodes(args.graph_dir))
    except (FileNotFoundError, ValueError) as error:
        log.error("%s", error)
        return 1
    by_label: dict[str, int] = {}
    for p in current:
        by_label[p.label] = by_label.get(p.label, 0) + 1
    log.info("%d passages: %s", len(current), ", ".join(f"{k} {v}" for k, v in sorted(by_label.items())))

    if args.command == "build":
        args.out_dir.mkdir(parents=True, exist_ok=True)
        rows = [{"vector_id": p.vector_id, "node_id": p.node_id, "label": p.label, "text": p.text} for p in current]
        (args.out_dir / "passages.jsonl").write_text(
            "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
        log.info("wrote %s", args.out_dir / "passages.jsonl")
        return 0

    try:
        config = settings()
        client = Client(config["CLOUDFLARE_ACCOUNT_ID"], config["CLOUDFLARE_API_TOKEN"])
        counts = push(client, config["VECTORIZE_INDEX"], current, args.out_dir / "manifest.json",
                      everything=args.all, dry_run=args.dry_run)
    except CloudflareError as error:
        log.error("%s", error)
        return 1
    log.info("%s: %d passages, embedded %d, deleted %d", "dry run" if args.dry_run else "done",
             counts["passages"], counts["embed"], counts["delete"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
