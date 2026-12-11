import datetime as dt

import pytest

from wor_ingest import sru


def test_parses_versions_oldest_first(fake_get):
    versions = sru.list_toestanden("BWBR0002747", fake_get)
    assert [v.version_id for v in versions] == ["2023-01-01_0", "2023-02-18_0"]
    assert versions[1].open_ended
    assert versions[0].valid_until == dt.date(2023, 2, 17)


def test_selects_version_in_force():
    versions = [
        sru.Toestand("B", "t", dt.date(2023, 1, 1), dt.date(2023, 2, 17), "/bwb/BWBR0000001/2023-01-01_0/xml/x"),
        sru.Toestand("B", "t", dt.date(2023, 2, 18), sru.OPEN_END, "/bwb/BWBR0000001/2023-02-18_0/xml/x"),
    ]
    assert sru.select_current(versions, dt.date(2023, 2, 1)).version_id == "2023-01-01_0"
    assert sru.select_current(versions, dt.date(2026, 12, 11)).version_id == "2023-02-18_0"
    with pytest.raises(sru.SruError):
        sru.select_current(versions, dt.date(2022, 1, 1))


def test_follows_pagination(sru_page):
    page_two = sru_page.replace(b"2023-02-18", b"2024-07-01").replace(b"2023-01-01", b"2024-01-01")
    page_one = sru_page.replace(
        b"</records>", b"</records><nextRecordPosition>3</nextRecordPosition>"
    )
    requested = []

    def get(url):
        requested.append(url)
        return page_two if "startRecord=3" in url else page_one

    versions = sru.list_toestanden("BWBR0002747", get)
    assert len(versions) == 4
    assert len(requested) == 2


def test_rejects_error_response():
    with pytest.raises(sru.SruError):
        sru.parse_response(b"<diagnostics><message>bad query</message></diagnostics>")


def test_rejects_records_for_another_law(sru_page):
    with pytest.raises(sru.SruError):
        sru.list_toestanden("BWBR9999999", lambda url: sru_page)


def test_search_url_asks_for_this_law():
    assert "dcterms.identifier%3D%3DBWBR0002747" in sru.search_url("BWBR0002747")
