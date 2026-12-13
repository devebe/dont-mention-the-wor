# web

User-facing site: chat UI, article viewer, disclaimer. Consumes chat-api.

Requirements and lessons from the first test page: `requirements.md`.

The site (React + Base Web, ADR 0010): `src/`, tests in `test/`, deployed as the Worker `chat`
(https://orchat.devebe.nl; the old workers.dev address redirects, ADR 0012). Explainer: `docs/explainers/web.md`; deploy:
`docs/workflows/deploy-web.md`; components: `COMPONENTS.md`.

`prototype/`: the test page the site was distilled from, kept for reference (do not deploy it: same
Worker name).

Workflow docs: `docs/workflows/`. Contracts: `docs/contracts/`.
