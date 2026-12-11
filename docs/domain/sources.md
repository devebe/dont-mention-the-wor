# Sources

Verified 2026-12-11.

## Identity
- Wet op de ondernemingsraden – BWB id `BWBR0002747`
- Human-readable: https://wetten.overheid.nl/BWBR0002747

## Step 1 – find versions (SRU search)
```
https://zoekservice.overheid.nl/sru/Search?x-connection=BWB&operation=searchRetrieve&version=2.0&maximumRecords=50&query=dcterms.identifier==BWBR0002747
```
- Returns one record per *toestand* (consolidated version); 31 at time of writing.
- Per record: `overheidbwb:geldigheidsperiode_startdatum` / `_einddatum` and `overheidbwb:locatie_toestand` (XML URL).
- Current version = the record with einddatum `9999-12-31` (or latest startdatum ≤ today).
- Quirk: with `Accept: */*` (curl's default) the service answers HTTP **406**, though the body is valid. Send `Accept: application/xml` to get a 200.

## Step 2 – download the version
```
https://repository.officiele-overheidspublicaties.nl/bwb/BWBR0002747/<date>_<n>/xml/BWBR0002747_<date>_<n>.xml
```
- Current at verification: `2023-02-18_0` (HTTP 200, `application/xml`, ~381 KB,
  sha256 `c49d6533454c9be9f2ef76ce9f94a2add719d8e3085c1fda17f6e5cd194188ca`).
- Schema: BWB-toestand 2016-1 (`toestand_2016-1.xsd`).

## Useful structure for the graph
- `<hoofdstuk>` (14), `<artikel>` (82) with `label="Artikel 27"` and a stable path in `bwb-ng-variabel-deel` (e.g. `/HoofdstukIVA/Artikel27`).
- Article metadata: `inwerking`, `bron` (e.g. `Stb.2023-29`), `status`.
- `<intref>` (139) = cross-references within the WOR → graph edges.
- `<extref>` (24) = references to other legislation.

## Change detection
New version ⇔ the SRU list gains a record / the current record's `locatie_toestand` changes. Hash the file to confirm.

---

# Rechtspraak Open Data (court rulings)

Verified 2026-12-11 against the technical documentation (v1.15, linked from
https://www.rechtspraak.nl/uitspraken/open-data) and live calls. Data is public domain (CC-0).

## Endpoints
- Search index: `https://data.rechtspraak.nl/uitspraken/zoeken` → Atom feed of ECLIs.
  Parameters: `creator`, `subject` (repeat = OR), `date` (1 or 2), `modified` (1 or 2,
  `YYYY-MM-DDTHH:MM:SS`), `type` (`Uitspraak`/`Conclusie`), `return=DOC` (only ECLIs with a document),
  `max` (≤ 1000), `from`, `sort` (`ASC`/`DESC`). Different parameter types combine with AND.
  **No full-text search.**
- One ruling: `https://data.rechtspraak.nl/uitspraken/content?id=<ECLI>` → RDF metadata,
  `<inhoudsindicatie>`, `<uitspraak>`/`<conclusie>` in namespace `http://www.rechtspraak.nl/schema/rechtspraak-1.0`.
- Value lists: `https://data.rechtspraak.nl/Waardelijst/Instanties`, `/Rechtsgebieden`,
  `/Proceduresoorten`.
- Stable link for people: `https://deeplink.rechtspraak.nl/uitspraak?id=<ECLI>`.

## Quirks found
- The base URL `https://data.rechtspraak.nl/uitspraken` returns **404**; it does not list the value
  lists, despite what older notes say.
- `from` is a **zero-based offset** (`from=1` skips the first result). The documentation's example
  (`from=501` for results 501–1000) is off by one.
- More than 1,000 matches are silently cut at 1,000: always page.
- A subject like `#civielRecht` includes all its sub-areas.
- The Ondernemingskamer has no identifier: it is `Gerechtshof_Amsterdam`, recognisable by "OK" in the
  case number. The kantonrechter falls under each rechtbank.
- Feed entries can carry `deleted="doc"` (document withdrawn) or `deleted="ecli"` (ECLI replaced).
- No published rate limit; the documentation asks for no simultaneous requests ("don't hammer the server").

## Volumes (2024, from live counts)
| Selection | Rulings |
|---|---|
| All civil law, all courts | ~22,000 |
| Ondernemingsrecht + arbeidsrecht, all courts | ~1,450 |
| …of which relevant (March 2024 sample, current filter) | 9 of 104 |
