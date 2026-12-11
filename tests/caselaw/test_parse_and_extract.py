import pytest

from caselaw_ingest import extract
from conftest import GHAMS, HR, RBMNE


def test_metadata(ruling):
    r = ruling(HR)
    assert (r.ecli, r.court_code, r.document_type) == (HR, "HR", "Uitspraak")
    assert r.decision_date == "2023-11-03"
    assert r.case_number == "22/04443"
    assert r.procedures == ["Cassatie", "Beschikking"]
    assert r.legal_areas == ["Civiel recht; Ondernemingsrecht"]
    assert "Wet op de ondernemingsraden" in r.summary


@pytest.mark.parametrize(
    "ecli, expected",
    [
        (GHAMS, [
            ("DE ONDERNEMINGSRAAD VAN DE KONINKLIJKE NEDERLANDSE AKADEMIE VAN WETENSCHAPPEN", "verzoeker", "works_council"),
            ("KONINKLIJKE NEDERLANDSE AKADEMIE VAN WETENSCHAPPEN", "verweerder", "company"),
        ]),
        (RBMNE, [
            ("Ondernemingsraad van Rijkswaterstaat Verkeer en Watermanagement", "verzoeker", "works_council"),
            (None, "verweerder", "company"),
        ]),
        (HR, [
            ("DE ONDERNEMINGSRAAD ALBERT HEIJN E-COMMERCE", "verzoeker in cassatie", "works_council"),
            ("ALBERT HEIJN ONLINE B.V.", "verweerder in cassatie", "company"),
        ]),
    ],
)  # fmt: skip
def test_parties_from_real_headers(ruling, ecli, expected):
    found = extract.parties(ruling(ecli).header_lines)
    assert len(found) == len(expected)
    for party, (name, role, kind) in zip(found, expected):
        if name:
            assert party.name == name
        assert (party.role, party.kind, party.confidence) == (role, kind, "high")


def test_parties_variants():
    lines = ["inzake", "[verzoeker] ,", "wonende te Utrecht,", "verzoeker,", "t e g e n",
             "de besloten vennootschap", "Voorbeeld B.V.,", "gevestigd te Amsterdam,", "verweerster."]
    found = extract.parties(lines)
    assert [(p.name, p.role, p.kind) for p in found] == [
        ("[verzoeker]", "verzoeker", "person"),
        ("Voorbeeld B.V.", "verweerder", "company"),
    ]


def test_parties_uncertain_without_two_sides():
    found = extract.parties(["inzake", "De COR van X,", "verzoeker,"])
    assert [(p.kind, p.confidence) for p in found] == [("works_council", "low")]
    assert extract.parties(["no header here"]) == []


@pytest.mark.parametrize(
    "text, articles",
    [
        ("op grond van artikel 27 lid 4 WOR", ["27"]),
        ("art. 25 lid 1, aanhef en onder g, Wet op de ondernemingsraden", ["25"]),
        ("de artikelen 25 en 26 van de WOR", ["25", "26"]),
        ("art. 35b WOR en art. 36 WOR", ["35b", "36"]),
        ("artikel 7:611 BW en de WOR", []),          # Civil Code, not WOR
        ("artikel 27 wor", []),                       # lowercase is not the abbreviation
        ("artikel 2 Wet op de Ondernemingsraden (WOR)", ["2"]),
    ],
)  # fmt: skip
def test_wor_articles(text, articles):
    assert extract.wor_articles(text) == articles


def test_wor_articles_from_real_ruling(ruling):
    assert extract.wor_articles(ruling(RBMNE).full_text) == ["2", "22a", "27"]


def test_relevance_general_terms(ruling, config):
    relevant, matches = extract.relevance(ruling(RBMNE), config)
    assert relevant and matches["ondernemingsraad"] > 0


def test_hoge_raad_must_refer_to_wor(ruling, config):
    r = ruling(HR)
    assert extract.relevance(r, config)[0]
    # The same ruling without any explicit WOR reference is not relevant from the Hoge Raad...
    r.summary = r.body_text = "Geschil over medezeggenschap en het adviesrecht van de ondernemingsraad."
    assert not extract.relevance(r, config)[0]
    # ...but would be from a rechtbank.
    r.ecli = "ECLI:NL:RBAMS:2023:1"
    assert extract.relevance(r, config)[0]


def test_record_shape(ruling, config):
    record = extract.build_record(ruling(GHAMS), extract.relevance(ruling(GHAMS), config)[1])
    assert record["url"] == "https://deeplink.rechtspraak.nl/uitspraak?id=" + GHAMS
    assert record["parties_confidence"] == "high"
    assert record["wor_articles"] == ["25", "26"]


# Regression cases from the live run of March 2024 (header lines as published).
LIVE_HEADERS = {
    "two joined cases (ECLI:NL:GHAMS:2024:519)": (
        ["beschikking van de Ondernemingskamer van 7 maart 2024", "inzake",
         "zaaknummer: 200.334.378/01", "DE ONDERNEMINGSRAAD VAN SABIC LIMBURG B.V.,",
         "gevestigd te Sittard,", "VERZOEKER,", "advocaat: mr. A.A.W. Terpstra,", "t e g e n",
         "de besloten vennootschap met beperkte aansprakelijkheid", "SABIC LIMBURG B.V.,",
         "VERWEERSTER,", "advocaten: mrs. P.G. Vestering en R.D. Beudeker.", "en inzake",
         "zaaknummer: 200.334.406/01 OK", "DE ONDERNEMINGSRAAD VAN SABIC INNOVATIVE PLASTICS B.V.,",
         "VERZOEKER,", "t e g e n", "de besloten vennootschap met beperkte aansprakelijkheid",
         "SABIC INNOVATIVE PLASTICS B.V.,", "VERWEERSTER,",
         "In het vervolg zullen partijen (ook) als volgt worden aangeduid:",
         "verzoeker in de zaak 200.334.378/01 als de OR Sabic Limburg;"],
        [("DE ONDERNEMINGSRAAD VAN SABIC LIMBURG B.V.", "verzoeker", "works_council"),
         ("SABIC LIMBURG B.V.", "verweerder", "company"),
         ("DE ONDERNEMINGSRAAD VAN SABIC INNOVATIVE PLASTICS B.V.", "verzoeker", "works_council"),
         ("SABIC INNOVATIVE PLASTICS B.V.", "verweerder", "company")],
    ),
    "counter-request, pseudonym looks like a role (ECLI:NL:RBZWB:2024:2664)": (
        ["inzake", "[verweerster] ,", "wonende te [plaats] ,",
         "verzoekster in de zaak van het verzoek, verweerster in de zaak van het tegenverzoek,",
         "tegen", "de publiekrechtelijke rechtspersoon Waterschap Brabantse Delta,",
         "verweerster in de zaak van het verzoek, verzoekster in de zaak van het tegenverzoek,",
         "Partijen zullen hierna “ [verzoekster/verweerster] ” en “Brabantse Delta” worden genoemd"],
        [("[verweerster]", "verzoeker", "person"),
         ("Waterschap Brabantse Delta", "verweerder", "company")],
    ),
    "intro at end of line, stichting with pseudonym (ECLI:NL:RBDHA:2024:9295)": (
        ["Beschikking van de kantonrechter in de zaak van:", "de Stichting [verzoeker],",
         "gevestigd te Voorburg,", "verzoekende partij,", "tegen", "[verweerder] ,",
         "wonende te [woonplaats] ,", "verwerende partij,"],
        [("[verzoeker]", "verzoeker", "company"), ("[verweerder]", "verweerder", "person")],
    ),
}  # fmt: skip


@pytest.mark.parametrize("case", LIVE_HEADERS)
def test_parties_live_regressions(case):
    lines, expected = LIVE_HEADERS[case]
    assert [(p.name, p.role, p.kind) for p in extract.parties(lines)] == expected
