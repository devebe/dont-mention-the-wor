import re
from pathlib import Path

import pytest

from caselaw_ingest import config as config_module
from caselaw_ingest import parse

FIXTURES = Path(__file__).parent / "fixtures"
GHAMS, RBMNE, HR = "ECLI:NL:GHAMS:2024:3423", "ECLI:NL:RBMNE:2024:1726", "ECLI:NL:HR:2023:1514"


def fixture_bytes(ecli: str) -> bytes:
    return (FIXTURES / (ecli.replace(":", "_") + ".xml")).read_bytes()


@pytest.fixture
def config():
    return config_module.load(environ={})


@pytest.fixture
def ruling():
    return lambda ecli: parse.parse(fixture_bytes(ecli))


class FakeClient:
    """Stands in for the HTTP client: serves fixture files and records every request."""

    def __init__(self, feed: bytes, documents: dict[str, bytes] | None = None):
        self.feed = feed
        self.documents = documents if documents is not None else {
            e: fixture_bytes(e) for e in (GHAMS, RBMNE, HR)
        }
        self.calls: list[tuple[str, list]] = []
        self.requests = 0

    def get(self, url, params=None):
        self.calls.append((url, params or []))
        self.requests += 1
        if url.endswith("/zoeken"):
            offset = int(dict(params)["from"])
            return self.feed if offset == 0 else self.feed_empty()
        ecli = dict(params)["id"]
        return self.documents[ecli]

    def feed_empty(self) -> bytes:
        return re.sub(rb"<entry.*</entry>\s*", b"", self.feed, flags=re.S)

    def content_calls(self) -> list[str]:
        return [dict(p)["id"] for url, p in self.calls if url.endswith("/content")]


@pytest.fixture
def feed() -> bytes:
    return (FIXTURES / "feed.xml").read_bytes()
