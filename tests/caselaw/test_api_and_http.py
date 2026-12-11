import io
import urllib.error

import pytest

from caselaw_ingest import api
from caselaw_ingest.http import Client, FetchError
from conftest import FakeClient


def test_parse_feed(feed):
    entries = api.parse_feed(feed)
    assert [e.ecli for e in entries][:3] == [
        "ECLI:NL:GHAMS:2024:3423", "ECLI:NL:RBMNE:2024:1726", "ECLI:NL:HR:2023:1514"
    ]
    assert entries[3].deleted == "ecli"
    assert entries[0].updated == "2025-08-21T10:02:33Z"


def test_search_sends_selection_and_pages(config, feed):
    small = config.__class__(**{**vars(config), "page_size": 4})
    client = FakeClient(feed)
    entries = list(api.search(client, small, modified_since=__import__("datetime").datetime(2026, 12, 1)))
    assert len(entries) == 4
    offsets = [dict(p)["from"] for url, p in client.calls]
    assert offsets == ["0", "4"]  # full page -> ask for the next one, starting at offset 4
    params = client.calls[0][1]
    assert sum(k == "creator" for k, _ in params) == len(config.creators)
    assert ("return", "DOC") in params and ("modified", "2026-12-01T00:00:00") in params


def test_rejects_non_feed():
    with pytest.raises(api.ApiError):
        api.parse_feed(b"<html/>")


class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def _client(responses, sleeps, clock=lambda: 0.0):
    def opener(request, timeout):
        outcome = responses.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return FakeResponse(outcome)

    return Client("test-agent", 1.0, opener=opener, sleep=sleeps.append, clock=clock)


def _http_error(code):
    return urllib.error.HTTPError("u", code, "x", {}, io.BytesIO(b"bad"))


def test_retries_on_429_and_5xx_then_succeeds():
    sleeps = []
    client = _client([_http_error(429), _http_error(503), b"ok"], sleeps)
    assert client.get("https://x") == b"ok"
    assert [s for s in sleeps if s >= 2] == [2.0, 4.0]  # exponential backoff


def test_client_errors_fail_immediately():
    client = _client([_http_error(400)], [])
    with pytest.raises(FetchError, match="HTTP 400"):
        client.get("https://x")


def test_rate_limit_spaces_requests():
    sleeps, now = [], [0.0]
    client = _client([b"a", b"b"], sleeps, clock=lambda: now[0])
    client.get("https://x")
    now[0] = 0.25
    client.get("https://x")
    assert sleeps == [0.75]


def test_user_agent_contact(config):
    from caselaw_ingest import config as config_module

    assert "mailto" not in config.user_agent
    with_contact = config_module.load(environ={"RECHTSPRAAK_CONTACT": "someone@example.org"})
    assert with_contact.user_agent.endswith("; mailto:someone@example.org)")
