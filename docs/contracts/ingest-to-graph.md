# Contract: ingest-to-graph

- Version: 1.0
- Producer: `services/ingest` (`wor-ingest fetch`)
- Consumer: `services/graph`

## Scope
How raw legislation snapshots are laid out on disk, what metadata comes with them, and how the
consumer finds the version currently in force.

## Shape
```
data/raw/
└── <bwb_id>/                          e.g. BWBR0002747
    ├── current.json                   pointer to the version in force
    └── <version_id>/                  e.g. 2023-02-18_0  (date it took effect + sequence)
        ├── <bwb_id>_<version_id>.xml  the file exactly as published (BWB-toestand 2016-1 schema)
        └── metadata.json
```

`current.json`
| Field | Meaning |
|---|---|
| `contract` | `ingest-to-graph/1.0` |
| `bwb_id` | Law identifier |
| `version_id` | Version in force when last fetched |
| `xml`, `metadata` | Paths relative to the `<bwb_id>/` folder |

`metadata.json`
| Field | Meaning |
|---|---|
| `contract` | `ingest-to-graph/1.0` |
| `bwb_id`, `title` | Law identifier and official title |
| `version_id` | Same as the folder name |
| `valid_from` | Date this version took effect (ISO date) |
| `valid_until` | Last day in force, or `null` while still in force |
| `source_url` | Where the XML was downloaded from |
| `file` | XML file name in the same folder |
| `sha256`, `size_bytes` | Of the XML file as stored |
| `fetched_at` | UTC timestamp of the download that produced this file |

## Guarantees
- The XML is byte-for-byte what overheid.nl published; ingest never edits it.
- Before writing, ingest checks the root is `<toestand>`, `bwb-id` and `inwerkingtreding` match the
  requested version, and at least one `<artikel>` exists. A failed check writes nothing.
- `sha256` always matches the stored file (enforced by `tests/contracts/test_ingest_to_graph.py`).
- A run that finds nothing new changes no files, so git diffs show only real changes.
- A version's XML may be replaced if the publisher corrects it; `sha256` and `fetched_at` change with it.
- `valid_until` of an older stored version is filled in once a newer version supersedes it.
- Consumers should use `current.json` rather than guess the latest folder.

## Changelog
- 1.0 (2026-12-11): first version.
