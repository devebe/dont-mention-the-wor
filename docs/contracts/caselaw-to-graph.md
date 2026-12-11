# Contract: caselaw-to-graph

- Version: 1.0
- Producer: `services/caselaw` (`caselaw-ingest`)
- Consumer: `services/graph`

## Scope
Court rulings about works councils, as collected from the Rechtspraak Open Data API: one record per
ruling, plus the ruling's XML exactly as published.

## Shape
```
data/caselaw/
├── rulings.jsonl     one JSON record per line, the main output
├── rulings.csv       the same records, flattened for spreadsheets (not for programs)
└── state.json        producer bookkeeping: consumers must not rely on it
data/raw/rechtspraak/
└── ECLI_NL_HR_2023_1514.xml    one per record; ":" in the ECLI replaced by "_"
```

### Record (`rulings.jsonl`), fields always present and in this order
| Field | Type | Meaning |
|---|---|---|
| `ecli` | string | European Case Law Identifier, e.g. `ECLI:NL:HR:2023:1514` |
| `document_type` | string | `Uitspraak` (ruling) or `Conclusie` (Advocate-General's opinion) |
| `court` | string | Court name, e.g. `Gerechtshof Amsterdam` (the Ondernemingskamer is part of it) |
| `court_code` | string | Court part of the ECLI: `HR`, `PHR`, `GHAMS`, `RBAMS`, … |
| `decision_date` | date | Date of the ruling |
| `publication_date` | date | Date published on rechtspraak.nl |
| `case_number` | string | As written by the court (formats differ per court) |
| `procedures` | list of strings | e.g. `["Cassatie", "Beschikking"]` |
| `legal_areas` | list of strings | e.g. `["Civiel recht; Ondernemingsrecht"]` |
| `summary` | string | *Inhoudsindicatie*, the court's own short summary (may be empty) |
| `url` | string | Stable deeplink to the ruling on rechtspraak.nl |
| `parties` | list | See below; empty when the header could not be read |
| `parties_confidence` | `high` \| `low` | `high` only if every party has a name and a role |
| `wor_articles` | list of strings | WOR articles cited anywhere in the text, e.g. `["25", "27", "35b"]`, sorted numerically |
| `matched_terms` | object | Filter term → number of matches, e.g. `{"ondernemingsraad": 37}` |
| `source_modified` | datetime | When the Rechtspraak last changed this ruling |

### Party
| Field | Meaning |
|---|---|
| `name` | As in the header. Natural persons are pseudonymised by the court, e.g. `[verzoeker]` |
| `role` | `verzoeker`, `verweerder`, `verzoeker in cassatie`, `verweerder in cassatie`, `appellant`, `geïntimeerde`, `belanghebbende`, or `null`. With a counter-request, the role in the main request |
| `kind` | `works_council`, `company` (any organisation), or `person` |
| `confidence` | `high` or `low` |

## Guarantees
- Every record matched the filter in `services/caselaw/config.toml`: for the Hoge Raad and its
  Parket the text explicitly names the WOR; for other courts it contains at least one filter term.
- Records are sorted by ECLI (numerically within a court and year) and unique; files are
  rewritten only when their content changes.
- Every record has its raw XML in `data/raw/rechtspraak/`, byte-for-byte as served.
- A ruling withdrawn by the Rechtspraak, or that stopped matching the filter, is removed
  (record and XML). Git history keeps the old version.
- `parties`, `wor_articles` and `matched_terms` are heuristic. Treat `confidence: low` as unverified.

## Changelog
- 1.0 (2026-12-11): first version.
