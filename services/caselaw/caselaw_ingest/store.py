"""Everything on disk. Changes are kept in memory and written together by flush(), so a run that
fails part-way leaves the previous files untouched. Layout: docs/contracts/caselaw-to-graph.md."""

from __future__ import annotations

import csv
import io
import json
import os
import re
import tempfile
from pathlib import Path

from . import CONTRACT

FIELDS = [
    "ecli", "document_type", "court", "court_code", "decision_date", "publication_date",
    "case_number", "procedures", "legal_areas", "summary", "url", "parties",
    "parties_confidence", "wor_articles", "matched_terms", "source_modified",
]  # fmt: skip


def raw_filename(ecli: str) -> str:
    return ecli.replace(":", "_") + ".xml"  # colons are not allowed in file names everywhere


def ecli_sort_key(ecli: str) -> tuple:
    parts = ecli.split(":")
    return tuple(int(p) if p.isdigit() else p for p in parts)


def atomic_write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temporary = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.")
    try:
        with os.fdopen(handle, "wb") as file:
            file.write(data)
        os.replace(temporary, path)
    except BaseException:
        Path(temporary).unlink(missing_ok=True)
        raise


class Store:
    def __init__(self, data_dir: Path, raw_dir: Path):
        self.data_dir, self.raw_dir = data_dir, raw_dir
        self.records_path = data_dir / "rulings.jsonl"
        self.csv_path = data_dir / "rulings.csv"
        self.state_path = data_dir / "state.json"

        self.state: dict = {"contract": CONTRACT, "last_success": None, "backfill": None, "seen": {}}
        if self.state_path.exists():
            self.state.update(json.loads(self.state_path.read_text(encoding="utf-8")))
        self.records: dict[str, dict] = {}
        if self.records_path.exists():
            for line in self.records_path.read_text(encoding="utf-8").splitlines():
                if line.strip():
                    record = json.loads(line)
                    self.records[record["ecli"]] = record
        self._raw_writes: dict[str, bytes] = {}
        self._raw_removals: set[str] = set()

    @property
    def seen(self) -> dict[str, dict]:
        return self.state["seen"]

    # ------------------------------------------------------------ changes (in memory)

    def put(self, record: dict, raw_xml: bytes) -> None:
        self.records[record["ecli"]] = record
        self._raw_writes[record["ecli"]] = raw_xml
        self._raw_removals.discard(record["ecli"])

    def remove(self, ecli: str) -> bool:
        self._raw_writes.pop(ecli, None)
        self._raw_removals.add(ecli)
        return self.records.pop(ecli, None) is not None

    def raw_path(self, ecli: str) -> Path:
        return self.raw_dir / raw_filename(ecli)

    # ------------------------------------------------------------ writing

    def flush(self) -> None:
        """Write raw files, then records, then state last: if anything fails before the state is
        written, the next run simply redoes the same work."""
        for ecli, raw in sorted(self._raw_writes.items()):
            path = self.raw_path(ecli)
            if not path.exists() or path.read_bytes() != raw:
                atomic_write(path, raw)
        for ecli in sorted(self._raw_removals):
            self.raw_path(ecli).unlink(missing_ok=True)
        self._raw_writes.clear()
        self._raw_removals.clear()

        ordered = [self.records[e] for e in sorted(self.records, key=ecli_sort_key)]
        lines = [json.dumps({f: r[f] for f in FIELDS}, ensure_ascii=False) for r in ordered]
        self._write_if_changed(self.records_path, "".join(line + "\n" for line in lines))
        self._write_if_changed(self.csv_path, _to_csv(ordered))

        state = {**self.state, "seen": dict(sorted(self.seen.items(), key=lambda i: ecli_sort_key(i[0])))}
        self._write_if_changed(self.state_path, json.dumps(state, indent=1, ensure_ascii=False) + "\n")

    @staticmethod
    def _write_if_changed(path: Path, text: str) -> None:
        data = text.encode("utf-8")
        if not path.exists() or path.read_bytes() != data:
            atomic_write(path, data)


def _to_csv(records: list[dict]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\n")
    writer.writerow(FIELDS)
    for record in records:
        row = []
        for field in FIELDS:
            value = record[field]
            if field == "parties":
                value = " | ".join(
                    f"{p['name']} [{p['role'] or '?'}; {p['kind']}; {p['confidence']}]" for p in value
                )
            elif field == "matched_terms":
                value = "; ".join(f"{k}:{n}" for k, n in value.items())
            elif isinstance(value, list):
                value = "; ".join(value)
            row.append(re.sub(r"\s+", " ", str(value)).strip())
        writer.writerow(row)
    return buffer.getvalue()
