# Contract: graph-to-chat

- Version: 0.2 (draft)
- Producer: `services/graph` (`wor_graph`: writes `data/graph/`, loads it into Neo4j)
- Consumers: `services/chat/worker` (reads Neo4j over its HTTPS Query API),
  `services/chat/chat_index` (reads `data/graph/nodes.jsonl` to build the vector index)

## Scope
Node and edge types, identifiers, citation format, how versions are exposed: as far as the chat
relies on them.

## Shape

### Files (`data/graph/`)
- `nodes.jsonl`: one JSON object per node: `id`, `label`, plus the properties of that label.
- `edges.jsonl`: one JSON object per relationship: `type`, `from`, `to`, plus the properties in
  `docs/domain/relationship-model.md` §4 (`layer`, `method`, `evidence_*`, `extraction_confidence`,
  `review`, `law_version`).
- `report.json`: counts, `model_version`, `law_version`, `built_at`.

### Neo4j
Every node has the label `Node` plus exactly one label from `services/graph/vocabulary.toml`, and the
same properties as in `nodes.jsonl` (including `id`, unique). Relationships have the type and
properties from `edges.jsonl`. One `(:GraphBuild)` node holds the report's scalar values.

### Identifiers (stable across rebuilds)
| Label | `id` pattern | Example |
|---|---|---|
| Law | `wor` | |
| Chapter | `wor:h:<roman>` | `wor:h:IVA` |
| Article | `wor:art:<nr>` | `wor:art:27` |
| Paragraph | `<article>:lid:<nr>` | `wor:art:27:lid:1` |
| Item | `<paragraph or article>:onder:<letter>`, nested with `:` | `wor:art:27:lid:1:onder:b` |
| Term | `term:<lowercase term>` | `term:ondernemer` |
| Ruling, Conclusie | `ecli:<ECLI>` | `ecli:ECLI:NL:HR:2023:1514` |
| RulingPassage | `<ruling id>:p:<n>`, `n` counting from 1 in reading order | `ecli:ECLI:NL:HR:2023:1514:p:7` |

### Properties the chat reads
| Label | Properties |
|---|---|
| Article | `number`, `text`, `repealed` |
| Paragraph | `number`, `text` |
| Item | `letter`, `text` |
| Chapter | `number`, `title` |
| Term | `term`, `definition` |
| Ruling, Conclusie | `ecli`, `court`, `decision_date`, `summary`, `url`, `stub` (true: only known from a reference, no text), `cites_wor` (true: the text cites a WOR article; absent on stubs) |
| RulingPassage | `ecli`, `ordinal`, `section` (`facts`, `proceedings`, `positions`, `reasoning`, `decision`, `other`), `section_title` (as written, may be empty), `numbers` (paragraph numbers covered, e.g. `["3.4", "3.5"]`, may be empty), `text` (about 1,500 characters, at most 3,000), `court`, `decision_date`, `url` (the ruling's), `cites_wor` (the ruling's) |
| Law | `title`, `version_id`, `valid_from` |
| any relationship | `layer`, `review`, `extraction_confidence`, `evidence_kind` |

Interpretation nodes (`Topic`, `LegalQuestion`, `Holding`, `Opinion`) are not built yet. When they
are, they must carry a `text` (Topic: name; LegalQuestion: the question; Holding/Opinion: answer and
reasoning), and LegalQuestion a `status` and `status_reviewed` (relationship-model §5, §8), so that
the chat can show them without a code change. Adding them is a minor version bump of this contract.

### Citation format
Derived from the `id`, not stored: `wor:art:27:lid:1:onder:b` → `art. 27 lid 1 onder b WOR`;
`ecli:ECLI:NL:HR:2023:1514` → `ECLI:NL:HR:2023:1514`; a passage → its ECLI plus `r.o.` and the
first and last of its `numbers`: `ECLI:NL:HR:2023:1514, r.o. 3.4–3.6` (just the ECLI when `numbers`
is empty).

## Guarantees
- `id` values follow the patterns above and do not change between builds for the same provision or
  ruling (relationship-model §8).
- Nothing outside the vocabulary is in the graph (the builder refuses it).
- Relationships with `review: rejected` may exist; the chat never uses them.
- Every RulingPassage has exactly one incoming `HAS_PASSAGE` from its ruling, which is in the
  collection (never a stub). Passages never cross a section of the ruling.
- The vector index (`chat_index`) uses node `id`s as keys, so a search hit can always be looked up
  in Neo4j by `id`.

## Changelog
- 0.2 (2026-12-14): `RulingPassage` nodes with the full text of rulings, `HAS_PASSAGE`, `cites_wor` on
  rulings, passage citation format (ADR 0015). Backward compatible: only new labels and properties.
- 0.1 (2026-12-11): first version, describing the law and case-law layers as built by `wor_graph`.
