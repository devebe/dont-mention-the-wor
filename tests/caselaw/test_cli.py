import json

import pytest

from caselaw_ingest import cli
from conftest import GHAMS, HR, RBMNE, FakeClient


@pytest.fixture
def env(tmp_path, monkeypatch, feed):
    client = FakeClient(feed)
    monkeypatch.setattr(cli, "make_client", lambda config: client)
    monkeypatch.delenv("GITHUB_OUTPUT", raising=False)
    data, raw = tmp_path / "caselaw", tmp_path / "raw"

    def run(*args):
        return cli.main(["--data-dir", str(data), "--raw-dir", str(raw), *args])

    return run, client, data, raw


def _records(data):
    return [json.loads(line) for line in (data / "rulings.jsonl").read_text().splitlines()]


def test_update_stores_relevant_rulings(env):
    run, client, data, raw = env
    assert run("update") == 0
    assert [r["ecli"] for r in _records(data)] == [GHAMS, HR, RBMNE]  # deterministic order
    assert (raw / "ECLI_NL_HR_2023_1514.xml").exists()
    state = json.loads((data / "state.json").read_text())
    assert state["last_success"]
    assert state["seen"]["ECLI:NL:RBAMS:2024:9999"]["status"] == "deleted-ecli"
    header = (data / "rulings.csv").read_text().splitlines()[0]
    assert header.startswith("ecli,document_type,court")


def test_unchanged_rulings_are_never_downloaded_again(env):
    run, client, data, raw = env
    run("update")
    first = client.content_calls()
    before = (data / "rulings.jsonl").read_bytes()
    run("update")
    assert client.content_calls() == first  # no new /content requests
    assert (data / "rulings.jsonl").read_bytes() == before


def test_irrelevant_ruling_is_remembered_but_not_stored(env, ruling):
    run, client, data, raw = env
    hr = client.documents[HR].replace(b"Wet op de ondernemingsraden", b"Wet X").replace(b"WOR", b"XYZ")
    client.documents[HR] = hr
    run("update")
    assert HR not in [r["ecli"] for r in _records(data)]
    assert json.loads((data / "state.json").read_text())["seen"][HR]["status"] == "not-relevant"
    assert not (raw / "ECLI_NL_HR_2023_1514.xml").exists()


def test_failed_run_writes_nothing(env):
    run, client, data, raw = env
    del client.documents[RBMNE]  # the second download "fails"
    client.documents = _Failing(client.documents)
    assert run("update") == 1
    assert not data.exists() or not any(data.iterdir())
    assert not raw.exists() or not any(raw.iterdir())


class _Failing(dict):
    def __missing__(self, key):
        from caselaw_ingest.http import FetchError

        raise FetchError(f"simulated failure for {key}")


def test_backfill_resumes_after_interruption(env):
    run, client, data, raw = env
    assert run("backfill", "--since", "2024-01-01", "--until", "2024-03-31", "--max-minutes", "0") == 0
    state = json.loads((data / "state.json").read_text())
    assert state["backfill"]["done_through"] == "2024-01"  # budget 0: one month, then stop
    run("backfill", "--since", "2024-01-01", "--until", "2024-03-31")
    state = json.loads((data / "state.json").read_text())
    assert state["backfill"]["done_through"] == "2024-03"
    assert state["last_success"] == state["backfill"]["started_at"]
    dates = [next(v for k, v in p if k == "date") for url, p in client.calls if url.endswith("/zoeken")]
    assert dates == ["2024-01-01", "2024-02-01", "2024-03-01"]  # January not repeated


def test_reparse_needs_no_network(env):
    run, client, data, raw = env
    run("update")
    calls = len(client.calls)
    assert run("reparse") == 0
    assert len(client.calls) == calls
    assert len(_records(data)) == 3
