# Tests

One folder per service, plus `contracts/` for tests that check each producer actually honours its contract.

Exception: the chat Worker is TypeScript; its tests live next to it in `services/chat/worker/test/`
(`npm test`), including the check that every response matches `docs/contracts/schemas/chat-api.schema.json`.
