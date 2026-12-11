from pathlib import Path

import pytest

FIXTURES = Path(__file__).parent / "fixtures"
CURRENT_URL = (
    "https://repository.officiele-overheidspublicaties.nl/bwb/BWBR0002747/"
    "2023-02-18_0/xml/BWBR0002747_2023-02-18_0.xml"
)
OLD_URL = CURRENT_URL.replace("2023-02-18", "2023-01-01")


def toestand_xml(valid_from: str, bwb_id: str = "BWBR0002747", text: str = "tekst") -> bytes:
    return (
        f'<?xml version="1.0" encoding="UTF-8"?><toestand bwb-id="{bwb_id}" '
        f'inwerkingtreding="{valid_from}"><wetgeving><wet-besluit><wettekst>'
        f'<artikel label="Artikel 1"><al>{text}</al></artikel>'
        f"</wettekst></wet-besluit></wetgeving></toestand>"
    ).encode()


@pytest.fixture
def sru_page() -> bytes:
    return (FIXTURES / "sru_page.xml").read_bytes()


@pytest.fixture
def fake_site(sru_page):
    """URL -> body map standing in for overheid.nl; tests may edit it."""
    return {
        "sru": sru_page,
        CURRENT_URL: toestand_xml("2023-02-18"),
        OLD_URL: toestand_xml("2023-01-01"),
    }


@pytest.fixture
def fake_get(fake_site):
    def get(url: str) -> bytes:
        if url.startswith("https://zoekservice.overheid.nl/sru/"):
            return fake_site["sru"]
        return fake_site[url]

    return get
