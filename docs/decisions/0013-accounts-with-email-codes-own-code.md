# 0013 – Accounts: email + 6-digit code, our own code on Workers + D1

- Status: accepted
- Date: 2026-12-13

## Context
Works council members want their conversations on every device. That needs accounts, which
reverses "no personal data is stored" (chat-api; ADR 0007) and brings the GDPR into full effect,
with the owner personally as controller. Requirements, GDPR list and test results:
`docs/requirements/accounts-and-sign-in.md`. Which accounts users have is unknown, so sign-in must
work for any email address; the owner chose email only, no passwords, no Google or Microsoft, and
to stay free where possible.

## Decision
- **Sign-in by email + 6-digit code.** A code is valid 10 minutes, once, with at most 5 wrong
  tries; at most 5 codes an hour per address. Codes and session tokens are stored only as hashes.
  The session is an `HttpOnly`, `Secure`, `SameSite=Lax`, host-only `__Host-` cookie on
  `orchat.devebe.nl` (ADR 0012).
- **Our own code**, not a library (variant B1 of the test): one small, reviewed module on Cloudflare
  Workers with **D1** for accounts, sessions, codes and conversations. Better Auth (B2) was tested
  and rejected: it stores IP address and browser per session, keeps session tokens readable, its
  defaults had to be overridden (plain-text codes), and it cannot limit codes per address.
- **Trial:** 3 questions in one conversation without an account, counted on the server per salted
  IP hash and day; then sign in. On sign-in the user is asked whether to keep the trial conversation.
- **Stored per user:** email address and conversations (questions and full responses), nothing
  else (no name, no IP address, no browser details).
- **Retention:** a conversation is deleted 30 days after its last question, an account 30 days after
  its last activity; expired codes and sessions daily. Delete-my-account and download-my-data are
  immediate.
- **Email:** Brevo (EU, free plan, 300 a day) sends the codes from the project's domain.

## Consequences
- Security-relevant code is ours: it needs its own tests and a review before going live, and the
  privacy statement, record of processing and a short DPIA (requirements §5) before accounts open.
- New contract(s) in `docs/contracts/` for the sign-in and conversation endpoints before any code;
  chat-api changes for the trial and the signed-in limits. ADR 0007's "no personal data" no longer
  holds for signed-in users (supersede the relevant part when the contract lands).
- Free at current scale: D1 and Workers free tiers, Brevo free plan; the domain about €7 a year.
- Without social logins or passkeys, users always need their mailbox to sign in; a code to a work
  address passes the employer's mail system, so the site suggests a private address.
