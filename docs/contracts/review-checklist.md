# Contract review checklist

Run for every change to a file in `docs/contracts/`.

- [ ] Is the change backward compatible? If not, is the version bumped and a migration described?
- [ ] Are all consumers identified and informed?
- [ ] Are field meanings unambiguous (units, language, nullability)?
- [ ] Do legal citations still resolve to the right article and version?
- [ ] Are contract tests in `tests/contracts/` updated?
- [ ] Is the changelog entry added?
