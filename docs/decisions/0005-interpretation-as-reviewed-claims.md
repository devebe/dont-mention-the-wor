# 0005 – Interpretation as reviewed claims; ambiguity is a first-class result

- Status: accepted
- Date: 2026-12-11

## Context
The knowledge graph combines the WOR with court rulings, to support an AI chat that helps works
councils. A confident-sounding answer is not enough: when courts disagree, or when it is unclear
whether they do, that assessment is as important as a direct answer. A confidence score alone
mixes up "did we read the source right?" with "is the law settled?".

## Decision
- Interpretation is modelled on two levels: wide `Topic` nodes (tied to a place in the law, for
  navigation) and narrow `LegalQuestion` nodes, answered by `Holding` nodes (rulings) and discussed by
  weaker `Opinion` nodes (Advocate-General, context only). Agreement, distinction and
  conflict are relationships between holdings, not between whole rulings.
- Every relationship records how it was made (source, pattern, interpretation, reviewer), its
  evidence, its extraction confidence, and its review state.
- Each LegalQuestion carries a legal standing (`settled`, `prevailing`, `contested`, `unclear`,
  `superseded`, `open`) that the chat must show.
- Machine-detected disagreement is only ever `POSSIBLY_CONFLICTS`, a review task. `CONFLICTS_WITH`,
  `OVERRULES` and `settled` require a human reviewer.
- Human reviews are stored in the repository as an input; the graph is rebuilt from sources plus
  reviews.
- The model is defined in `docs/domain/relationship-model.md`, and the graph builder enforces it.

## Consequences
- The chat can say "courts disagree" or "not yet assessed" instead of guessing.
- Interpretation needs a review workflow and someone to do it. There is no legal reviewer yet, so
  all interpretation is `unreviewed`, statuses are shown as *proposed*, and the UI shows a
  "not reviewed by a lawyer; verify before acting" disclaimer on every answer.
- More node types and properties than a plain citation graph, in exchange for traceable answers.
