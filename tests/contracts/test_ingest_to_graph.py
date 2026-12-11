"""Checks that committed snapshots honour docs/contracts/ingest-to-graph.md."""

import hashlib
import json
from pathlib import Path

import pytest

RAW = Path(__file__).resolve().parents[2] / "data" / "raw"
REQUIRED = {
    "contract", "bwb_id", "title", "version_id", "valid_from", "valid_until",
    "source_url", "file", "sha256", "size_bytes", "fetched_at",
}
pointers = sorted(RAW.glob("*/current.json"))


@pytest.mark.skipif(not pointers, reason="no snapshots in data/raw yet")
@pytest.mark.parametrize("pointer_path", pointers, ids=lambda p: p.parent.name)
def test_current_pointer_resolves(pointer_path):
    pointer = json.loads(pointer_path.read_text())
    law_dir = pointer_path.parent
    assert pointer["contract"].startswith("ingest-to-graph/1.")
    assert (law_dir / pointer["xml"]).is_file()
    assert (law_dir / pointer["metadata"]).is_file()


@pytest.mark.parametrize("metadata_path", sorted(RAW.glob("*/*/metadata.json")), ids=str)
def test_snapshot_metadata(metadata_path):
    metadata = json.loads(metadata_path.read_text())
    assert REQUIRED <= metadata.keys()
    assert metadata["contract"].startswith("ingest-to-graph/1.")
    assert metadata_path.parent.name == metadata["version_id"]
    assert metadata_path.parent.parent.name == metadata["bwb_id"]
    body = (metadata_path.parent / metadata["file"]).read_bytes()
    assert hashlib.sha256(body).hexdigest() == metadata["sha256"]
    assert len(body) == metadata["size_bytes"]
