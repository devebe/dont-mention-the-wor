"""Write snapshots to disk in the layout promised by docs/contracts/ingest-to-graph.md."""

from __future__ import annotations

import datetime as dt
import hashlib
import json
from dataclasses import dataclass
from pathlib import Path

from defusedxml import ElementTree as ET

from . import CONTRACT
from .sru import Toestand


class ValidationError(RuntimeError):
    pass


@dataclass(frozen=True)
class SaveResult:
    version_id: str
    status: str  # "new" | "updated" | "unchanged"
    xml_path: Path


def version_dir(root: Path, bwb_id: str, version_id: str) -> Path:
    return root / bwb_id / version_id


def xml_filename(bwb_id: str, version_id: str) -> str:
    return f"{bwb_id}_{version_id}.xml"


def validate(toestand: Toestand, body: bytes) -> None:
    """Refuse to store anything that is not the version we asked for."""
    try:
        root = ET.fromstring(body)
    except ET.ParseError as error:
        raise ValidationError(f"{toestand.version_id}: not valid XML: {error}") from error
    if root.tag != "toestand":
        raise ValidationError(f"{toestand.version_id}: root is <{root.tag}>, expected <toestand>")
    if root.get("bwb-id") != toestand.bwb_id:
        raise ValidationError(
            f"{toestand.version_id}: bwb-id is {root.get('bwb-id')!r}, expected {toestand.bwb_id!r}"
        )
    if root.get("inwerkingtreding") != toestand.valid_from.isoformat():
        raise ValidationError(
            f"{toestand.version_id}: inwerkingtreding is {root.get('inwerkingtreding')!r}, "
            f"expected {toestand.valid_from.isoformat()!r}"
        )
    if root.find(".//artikel") is None:
        raise ValidationError(f"{toestand.version_id}: contains no <artikel>")


def _source_fields(toestand: Toestand) -> dict:
    return {
        "bwb_id": toestand.bwb_id,
        "title": toestand.title,
        "version_id": toestand.version_id,
        "valid_from": toestand.valid_from.isoformat(),
        "valid_until": None if toestand.open_ended else toestand.valid_until.isoformat(),
        "source_url": toestand.xml_url,
    }


def _write_json(path: Path, data: dict) -> None:
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def _read_json(path: Path) -> dict | None:
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def save(root: Path, toestand: Toestand, body: bytes, fetched_at: dt.datetime) -> SaveResult:
    validate(toestand, body)
    folder = version_dir(root, toestand.bwb_id, toestand.version_id)
    xml_path = folder / xml_filename(toestand.bwb_id, toestand.version_id)
    sha256 = hashlib.sha256(body).hexdigest()

    previous = _read_json(folder / "metadata.json")
    if previous and previous.get("sha256") == sha256 and xml_path.exists():
        return SaveResult(toestand.version_id, "unchanged", xml_path)

    folder.mkdir(parents=True, exist_ok=True)
    xml_path.write_bytes(body)
    _write_json(
        folder / "metadata.json",
        {
            "contract": CONTRACT,
            **_source_fields(toestand),
            "file": xml_path.name,
            "sha256": sha256,
            "size_bytes": len(body),
            "fetched_at": fetched_at.astimezone(dt.UTC).isoformat(timespec="seconds"),
        },
    )
    return SaveResult(toestand.version_id, "updated" if previous else "new", xml_path)


def refresh_metadata(root: Path, toestanden: list[Toestand]) -> list[str]:
    """Update stored versions whose SRU details changed (e.g. an end date once superseded)."""
    changed = []
    for toestand in toestanden:
        path = version_dir(root, toestand.bwb_id, toestand.version_id) / "metadata.json"
        metadata = _read_json(path)
        if metadata is None:
            continue
        updated = {**metadata, **_source_fields(toestand)}
        if updated != metadata:
            _write_json(path, updated)
            changed.append(toestand.version_id)
    return changed


def set_current(root: Path, toestand: Toestand) -> bool:
    """Point current.json at this version. Returns True if the pointer moved."""
    path = root / toestand.bwb_id / "current.json"
    folder = Path(toestand.version_id)
    pointer = {
        "contract": CONTRACT,
        "bwb_id": toestand.bwb_id,
        "version_id": toestand.version_id,
        "xml": str(folder / xml_filename(toestand.bwb_id, toestand.version_id)),
        "metadata": str(folder / "metadata.json"),
    }
    if _read_json(path) == pointer:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    _write_json(path, pointer)
    return True
