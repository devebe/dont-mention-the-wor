"""Decide relevance and pull out parties and WOR articles. Heuristic by nature: see the explainer."""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass

from .config import Config
from .parse import Ruling

DEEPLINK = "https://deeplink.rechtspraak.nl/uitspraak?id="

# ---------------------------------------------------------------- relevance


def matched_terms(text: str, terms: dict[str, re.Pattern]) -> dict[str, int]:
    counts = {label: len(pattern.findall(text)) for label, pattern in terms.items()}
    return {label: n for label, n in counts.items() if n}


def relevance(ruling: Ruling, config: Config) -> tuple[bool, dict[str, int]]:
    text = ruling.full_text
    matches = matched_terms(text, config.terms)
    if ruling.court_code in config.strict_courts:
        strict = matched_terms(text, config.strict_terms)
        return bool(strict), {**matches, **strict}
    return bool(matches), matches


# ---------------------------------------------------------------- WOR articles

# "art. 27 lid 4 WOR", "artikelen 25 en 26 van de WOR", "art. 25 lid 1, aanhef en onder g,
# Wet op de ondernemingsraden". "WOR" itself must be in capitals; the rest ignores case.
_WOR_REFERENCE = re.compile(
    r"\bart(?:ikel(?:en)?|t?\.)\s*"
    r"(?P<numbers>\d+[a-z]?(?:\s*(?:,|en|t/m|-)\s*\d+[a-z]?)*)"
    r"(?:(?!\bart)[^.;():\n]){0,60}?"
    r"\s(?:van\s+de\s+)?(?:(?-i:WOR)\b|wet\s+op\s+de\s+ondernemingsraden)",
    re.IGNORECASE,
)
_NUMBER = re.compile(r"(\d+)([a-z]?)", re.IGNORECASE)
_HIGHEST_WOR_ARTICLE = 60  # sanity bound: the WOR ends around art. 53


def wor_article_mentions(text: str) -> list[tuple[str, str]]:
    """Every (article, quoted citation) pair, in order of appearance, e.g. ("27", "artikel 27 lid 4 WOR")."""
    mentions = []
    for match in _WOR_REFERENCE.finditer(text):
        for number, suffix in _NUMBER.findall(match["numbers"]):
            if 1 <= int(number) <= _HIGHEST_WOR_ARTICLE:
                mentions.append((f"{int(number)}{suffix.lower()}", match.group(0)))
    return mentions


def wor_articles(text: str) -> list[str]:
    found = {article for article, _ in wor_article_mentions(text)}
    return sorted(found, key=lambda a: (int(_NUMBER.match(a)[1]), _NUMBER.match(a)[2]))


# ---------------------------------------------------------------- parties

# The party list starts after a line ending in "inzake" / "in de zaak van" (sometimes at the end of
# "Beschikking van de kantonrechter in de zaak van:"), is split by "tegen", and ends at the line
# that introduces short names ("Partijen zullen hierna ... worden genoemd").
_INTRO = re.compile(
    r"\b(?:inzake|in de zaak van|in het geding tussen|op het verzoek van|op de verzoeken van)\s*:?$",
    re.IGNORECASE,
)
_SEPARATOR = re.compile(r"^(?:t\s*e\s*g\s*e\s*n|en|en inzake)\s*:?$", re.IGNORECASE)
_END = re.compile(r"^(?:in het vervolg|partijen zullen|hierna zullen|de zaak in het kort)\b", re.IGNORECASE)
_PSEUDONYM = re.compile(r"\[[^\]]*\]")
_ROLES = [  # most specific first
    (r"\bverzoek(?:er|ster|ers|sters)\s+(?:tot|in)\s+cassatie", "verzoeker in cassatie"),
    (r"\bverweer(?:der|ster|ders|sters)\s+in\s+cassatie", "verweerder in cassatie"),
    (r"\bverzoek(?:er|ster|ers|sters)\b|\bverzoekende\s+partij", "verzoeker"),
    (r"\bverweer(?:der|ster|ders|sters)\b|\bverwerende\s+partij", "verweerder"),
    (r"\bappellant(?:e|en)?\b", "appellant"),
    (r"\bge[iï]ntimeerde?n?\b", "geïntimeerde"),
    (r"\bbelanghebbende?n?\b", "belanghebbende"),
]
_ROLES = [(re.compile(pattern, re.IGNORECASE), role) for pattern, role in _ROLES]
_LEGAL_FORM = re.compile(
    r"^(?:de|het)\s+(?:publiekrechtelijke\s+rechtspersoon|besloten\s+vennootschap"
    r"(?:\s+met\s+beperkte\s+aansprakelijkheid)?|naamloze\s+vennootschap|stichting|vereniging"
    r"(?:\s+met\s+volledige\s+rechtsbevoegdheid)?|co[oö]peratie|rechtspersoon\s+naar\s+\S+\s+recht)"
    r"\b\s*",
    re.IGNORECASE,
)
_WORKS_COUNCIL = re.compile(
    r"ondernemingsraad|\b[CGE]?OR\b|medezeggenschapsraad|personeelsvertegenwoordiging"
    r"|personeelsraad",
    re.IGNORECASE,
)
_NOT_A_NAME = re.compile(
    r"^(?:\d+\.?|(?:gevestigd|zetelend|wonende?|kantoorhoudende?|hierna|verder|advocaten?|"
    r"gemachtigden?|procesadvocaat|eerst|niet verschenen|zaaknummer|zaak/rolnr|zaaknr)\b)",
    re.IGNORECASE,
)


_ABBREVIATION_END = re.compile(r"\b(?:[A-Za-z]\.){2,}$")


@dataclass(frozen=True)
class Party:
    name: str
    role: str | None
    kind: str  # "works_council" | "company" | "person" (pseudonymised natural person)
    confidence: str  # "high" | "low"


def _kind(name: str, has_legal_form: bool) -> str:
    if _WORKS_COUNCIL.search(name):
        return "works_council"
    if name.startswith("[") and not has_legal_form:
        return "person"  # natural persons are pseudonymised, e.g. "[verzoeker]"
    return "company"


def _role(text: str) -> str | None:
    """The role named first. A party in a counter-request has two ("verzoekende partij in het
    verzoek, verwerende partij in het tegenverzoek"); the first is its role in the main request."""
    text = _PSEUDONYM.sub(" ", text)  # "[verweerster]" is a name, not a role
    hits = [
        (match.start(), priority, label)
        for priority, (pattern, label) in enumerate(_ROLES)
        if (match := pattern.search(text))
    ]
    return min(hits)[2] if hits else None


def _party(block: list[str]) -> Party | None:
    name, has_legal_form, name_index = "", False, 0
    for index, line in enumerate(block):
        has_legal_form |= bool(_LEGAL_FORM.match(line))
        candidate = _LEGAL_FORM.sub("", line).strip(" ,;:")
        if candidate.endswith(".") and not _ABBREVIATION_END.search(candidate):
            candidate = candidate[:-1].rstrip()  # sentence dot, but keep "B.V." / "N.V."
        if candidate and not _NOT_A_NAME.match(candidate):
            name, name_index = candidate, index
            break
    if not name:
        return None
    role = _role(" ".join(block[name_index + 1 :]))
    several = sum(bool(re.match(r"^\d+\.", line)) for line in block) > 1
    confidence = "high" if role and not several else "low"
    return Party(name=name, role=role, kind=_kind(name, has_legal_form), confidence=confidence)


def parties(header_lines: list[str]) -> list[Party]:
    start = next((i for i, line in enumerate(header_lines) if _INTRO.search(line)), None)
    if start is None:
        return []
    blocks: list[list[str]] = [[]]
    for line in header_lines[start + 1 :]:
        if _END.match(line):
            break
        if _SEPARATOR.match(line):
            blocks.append([])
        else:
            blocks[-1].append(line)
    found = [p for block in blocks if block and (p := _party(block))]
    if len(found) < 2:  # a dispute has two sides; anything else is a guess
        found = [Party(p.name, p.role, p.kind, "low") for p in found]
    return found


# ---------------------------------------------------------------- record


def build_record(ruling: Ruling, matches: dict[str, int]) -> dict:
    found = parties(ruling.header_lines)
    return {
        "ecli": ruling.ecli,
        "document_type": ruling.document_type,
        "court": ruling.court,
        "court_code": ruling.court_code,
        "decision_date": ruling.decision_date,
        "publication_date": ruling.publication_date,
        "case_number": ruling.case_number,
        "procedures": ruling.procedures,
        "legal_areas": ruling.legal_areas,
        "summary": ruling.summary,
        "url": DEEPLINK + ruling.ecli,
        "parties": [asdict(p) for p in found],
        "parties_confidence": (
            "high" if found and all(p.confidence == "high" for p in found) else "low"
        ),
        "wor_articles": wor_articles(ruling.full_text),
        "matched_terms": dict(sorted(matches.items())),
        "source_modified": ruling.modified,
    }
