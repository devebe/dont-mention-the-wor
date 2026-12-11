"""Load services/caselaw/config.toml."""

from __future__ import annotations

import os
import re
import tomllib
from dataclasses import dataclass
from pathlib import Path

DEFAULT_PATH = Path(__file__).resolve().parents[1] / "config.toml"


@dataclass(frozen=True)
class Config:
    base_url: str
    min_interval: float
    page_size: int
    user_agent: str
    creators: tuple[str, ...]
    subjects: tuple[str, ...]
    terms: dict[str, re.Pattern]
    strict_courts: frozenset[str]
    strict_terms: dict[str, re.Pattern]


def _compile(table: dict[str, str]) -> dict[str, re.Pattern]:
    return {label: re.compile(pattern) for label, pattern in table.items()}


def load(path: Path = DEFAULT_PATH, environ: dict[str, str] | None = None) -> Config:
    environ = os.environ if environ is None else environ
    data = tomllib.loads(path.read_text(encoding="utf-8"))
    api, selection, filters = data["api"], data["selection"], data["filter"]

    contact = environ.get(api["contact_env"], "").strip()
    details = api["client_url"] + (f"; mailto:{contact}" if contact else "")
    return Config(
        base_url=api["base_url"].rstrip("/"),
        min_interval=1.0 / float(api["requests_per_second"]),
        page_size=int(api["page_size"]),
        user_agent=f"{api['client_name']} (+{details})",
        creators=tuple(selection["creators"]),
        subjects=tuple(selection["subjects"]),
        terms=_compile(filters["terms"]),
        strict_courts=frozenset(filters["strict"]["courts"]),
        strict_terms=_compile(filters["strict"]["terms"]),
    )
