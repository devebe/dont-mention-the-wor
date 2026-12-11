import json

import pytest

from conftest import CURRENT_URL, toestand_xml
from wor_ingest import cli, store


@pytest.fixture
def run(tmp_path, fake_get, monkeypatch):
    monkeypatch.setattr(cli.http, "get", fake_get)
    monkeypatch.delenv("GITHUB_OUTPUT", raising=False)

    def _run(*extra):
        return cli.main(["fetch", "--data-dir", str(tmp_path), "--today", "2026-12-11", *extra])

    return _run


def test_first_run_stores_current_version(run, tmp_path, capsys):
    assert run() == 0
    folder = tmp_path / "BWBR0002747" / "2023-02-18_0"
    assert (folder / "BWBR0002747_2023-02-18_0.xml").exists()
    metadata = json.loads((folder / "metadata.json").read_text())
    assert metadata["valid_until"] is None
    assert metadata["source_url"] == CURRENT_URL
    assert not (tmp_path / "BWBR0002747" / "2023-01-01_0").exists()
    assert "changes written" in capsys.readouterr().out


def test_second_run_changes_nothing(run, tmp_path, capsys):
    run()
    before = {p: p.read_bytes() for p in tmp_path.rglob("*") if p.is_file()}
    capsys.readouterr()
    assert run() == 0
    after = {p: p.read_bytes() for p in tmp_path.rglob("*") if p.is_file()}
    assert before == after
    assert "no changes" in capsys.readouterr().out


def test_corrected_file_is_marked_updated(run, fake_site, capsys):
    run()
    fake_site[CURRENT_URL] = toestand_xml("2023-02-18", text="gecorrigeerd")
    capsys.readouterr()
    run()
    assert "2023-02-18_0: updated" in capsys.readouterr().out


def test_all_fetches_history(run, tmp_path):
    run("--all")
    assert sorted(p.name for p in (tmp_path / "BWBR0002747").iterdir()) == [
        "2023-01-01_0",
        "2023-02-18_0",
        "current.json",
    ]


def test_wrong_document_is_refused_and_nothing_written(run, fake_site, tmp_path, capsys):
    fake_site[CURRENT_URL] = toestand_xml("2023-02-18", bwb_id="BWBR0000000")
    assert run() == 1
    assert "bwb-id" in capsys.readouterr().err
    assert not any(tmp_path.rglob("*.xml"))


def test_github_output(run, tmp_path, monkeypatch):
    output = tmp_path / "gh_output"
    monkeypatch.setenv("GITHUB_OUTPUT", str(output))
    run()
    assert output.read_text() == "changed=true\nversion=2023-02-18_0\n"


def test_validate_requires_articles():
    toestand = store.Toestand(
        "BWBR0002747", "t", store.dt.date(2023, 2, 18), store.dt.date(9999, 12, 31), CURRENT_URL
    )
    with pytest.raises(store.ValidationError):
        store.validate(toestand, b'<toestand bwb-id="BWBR0002747" inwerkingtreding="2023-02-18"/>')
