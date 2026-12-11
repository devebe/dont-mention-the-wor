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
- Quirk: the service answered HTTP **406** while still returning a valid body. Don't rely on the status code alone; check the body parses and has `numberOfRecords`.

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
