# Requirements: accounts, sign-in and synced conversations

- Status: draft (gathering requirements; nothing built)
- Date: 2026-12-13
- Leads to: an ADR in `docs/decisions/`, chat-api 0.5 (or a new `accounts-api` contract), a privacy
  statement on the site.

This is **not legal advice**: the GDPR section below lists what we understand the law to require so
we can design for it. Before going live with accounts, have it checked by someone qualified in Dutch
privacy law (or at least against the guidance of the Autoriteit Persoonsgegevens).

## 1. What we heard (2026-12-13)

| Question | Answer |
|---|---|
| What should an account give a user? | **Synced conversations**: the same conversations on every device. |
| Which accounts do users have? | **Unknown.** So sign-in must work for any email address, not only Google. |
| Can people use the chat without an account? | **One conversation without an account, then sign in** to continue or start another. |
| What may the server keep? | **Email address and conversations.** |
| Law | It must be done correctly under the **EU GDPR** (AVG). |
| Who is responsible? | **The owner personally** is the controller. |
| Retention | **One month**: a conversation is deleted 30 days after its last question; an account 30 days after its last sign-in or question. |
| Trial size | **3 questions** in one conversation without an account; then sign in to keep asking. |
| Sign-in method | **Email only, with a 6-digit code.** No Google, no Microsoft, no passwords. |
| Cost | **Free where at all possible.** |

## 2. Why this is a big change
Today the site keeps **no personal data** (chat-api "Guarantees"; `services/web/requirements.md`
says accounts are "not planned"). Conversations live only in the browser; visitors are a salted
hash of the IP address, deleted daily. With accounts we will keep, per user, an email address and
the full text of their questions and answers. Works council questions can name the employer, a
reorganisation, or colleagues, and occasionally health or other **special category data**
(GDPR art. 9) typed in by the user. We must treat the whole store as sensitive.

## 3. Functional requirements

**Anonymous trial**
- F1. A visitor without an account can ask **3 questions in one conversation** (the first and two
  follow-ups) exactly as today, kept in the browser only.
- F2. A 4th question, or starting a new conversation, asks the visitor to sign in. The wording
  explains why (to keep asking and keep conversations across devices).
- F3. On sign-in, the visitor is **asked** whether to move the trial conversation into the account
  (default: yes). Nothing is uploaded before they sign in.
- F4. The trial limit is enforced by the server, not only the browser (clearing localStorage must
  not give unlimited trials). Open: how to do that without new personal data (IP hash, as now?).

**Sign-in**
- F5. **Email + 6-digit code**: the user types an email address, receives a code, types it in. Works
  with any email address. No Google or Microsoft sign-in.
- F5a. A code is valid for 10 minutes and for one use, at most 5 wrong tries, after which a new code
  is needed. Codes are stored only as a hash. At most a few codes per address and per IP per hour.
- F5b. Typing the code works on another device than the one that reads the mail (no link to click,
  so in-app browsers and "mail on phone, chat on laptop" both work).
- F6. No passwords to manage for us (no password database, no resets).
- F7. Works on phone and laptop, in Safari (incl. iOS), Chrome, Firefox, Edge, and acceptably in the
  browser built into apps (WhatsApp, LinkedIn, Teams), where links to the site are often opened.
- F8. Sign out, also "sign out everywhere".
- F9. A user can use a **private** email address; the site says why that may be wise (see S6).

**Synced conversations**
- F10. Conversations, their turns (question + full response as the chat returned it) and titles are
  stored per account and shown on every device the user is signed in on.
- F11. Rename and delete work as today, and deletions are real deletions on the server.
- F12. Works with the chat as it is: the chat Worker stays stateless about answers (ADR 0007/0008);
  storage is a separate part (see §6).

**Account management (also GDPR rights, §5)**
- F13. "Download my data": all conversations and account data as a JSON file.
- F14. "Delete my account": removes the account and every conversation, immediately and for good
  (and from backups within a stated period).
- F15. Change email address.

## 4. Non-functional requirements
- N1. **Cost**: stays free or near-free at current scale (tens of users, 60 questions a day).
- N2. **Few processors**: every outside service that sees personal data is a processor we must
  list and have an agreement with. Fewer is better; EU-based or EU-hosted preferred.
- N3. **Data in the EU** where the platform allows it (Cloudflare D1 / Durable Objects jurisdiction
  options to be verified in the test).
- N4. **Security**: sessions in `HttpOnly`, `Secure`, `SameSite` cookies or short-lived tokens; no
  tokens in localStorage; CSRF protection; rate limits on sign-in and on emails sent.
- N5. **No tracking**: no analytics or advertising cookies, no third-party scripts beyond what
  sign-in strictly needs.
- N6. **Contracts first**: storage and auth endpoints get a contract in `docs/contracts/` before code.
- N7. (Prepared in ADR 0012: both on `orchat.devebe.nl`.) Site and API should share one origin (or one site) so session cookies work. Today they are
  `chat.…workers.dev` and `wor-llm-config.…workers.dev`; this may be the moment for the `.nl` domain
  or a service binding from the site Worker to the chat Worker.

## 5. GDPR requirements (to be checked by a privacy professional)

| # | Requirement | GDPR | What it means here |
|---|---|---|---|
| G1 | **Controller identified** | art. 13(1)(a) | The owner personally. The privacy statement gives their name and a contact address (a dedicated address is fine; it must be read). A private person running a public service is not covered by the household exemption (art. 2(2)(c)): the GDPR applies in full. |
| G2 | **Lawful basis** per purpose | art. 6 | Account + sync: *performance of a contract* (6(1)(b)), the user asks for the service. Not consent for that, and nothing else (no marketing, no profiling). |
| G3 | **Special category data** | art. 9 | We don't ask for it, but users may type it. Minimise: don't use conversations for anything but showing them back; warn in the UI not to enter names or health details of colleagues. |
| G4 | **Data minimisation** | art. 5(1)(c) | Keep email + conversations only. No name, no profile picture, no phone number. |
| G5 | **Storage limitation** | art. 5(1)(e) | **30 days**: a conversation is deleted 30 days after its last question; an account (and so its email address) 30 days after its last sign-in or question. A daily job does the deleting. Open: a reminder email a few days before (costs emails, and is itself a processing purpose to state). Backups: the store's point-in-time recovery must not keep data much longer; state its window in the privacy statement. |
| G6 | **Privacy statement** in plain language, NL and EN | art. 12–14 | What, why, basis, retention, processors, transfers outside the EU, rights, the right to complain to the Autoriteit Persoonsgegevens. Linked at sign-in. |
| G7 | **Rights** | art. 15–21 | Access + portability (F13), erasure (F14), rectification (F15), objection. Answer requests within one month. |
| G8 | **Processors with agreements** | art. 28 | Cloudflare (hosting, storage; Workers AI already sees questions today) and the email sender. Each needs a DPA (usually in their terms). |
| G9 | **Transfers outside the EEA** | art. 44–49 | US providers: check EU-US Data Privacy Framework certification or SCCs, and say so in the privacy statement. |
| G10 | **Security** | art. 32 | Encryption in transit (given) and at rest (check the store), access to the database limited to the operator, no personal data in logs (Worker `observability` is on: check what it records). |
| G11 | **Breach procedure** | art. 33–34 | A runbook in `docs/workflows/`: notify the AP within 72 hours, users if high risk. |
| G12 | **Record of processing** | art. 30 | A short register (small organisations are exempt only for occasional processing; ours is ongoing). |
| G13 | **DPIA** | art. 35 | Likely advisable: possibly sensitive content about employment relations, new technology (LLM). A short DPIA before launch. |
| G14 | **Cookies** | Telecommunicatiewet art. 11.7a | A strictly necessary session cookie needs no consent banner; anything else does, so we add nothing else. |
| G15 | **Age** | art. 8 | Users are adults (works council members); say the service is for 16+ / works council members. |
| G16 | **Privacy by design** | art. 25 | The anonymous trial stays as private as today; nothing is uploaded before sign-in (F3). |

Also changes: the chat-api "No personal data is stored" guarantee, ADR 0007 (visitor = IP hash),
and the disclaimer stays on every answer, also in stored conversations.

**Note on work addresses:** with email codes no employer sees a *sign-in*, but a code sent to a
work address passes through the employer's mail system, which shows that the person uses the site.
The sign-in screen suggests a private address (F9).

## 6. Choices to test (after the owner's answers)
Email-only with a code leaves two things to choose: **who sends the email** and **who runs the
sign-in**.

### Sending the codes: needs our own domain
An email from a `workers.dev` address can't be sent: mail providers require a domain we control
(SPF/DKIM/DMARC records), or the codes land in spam. So **a domain is the one cost we can't avoid**:
a `.nl` domain costs about €7 a year incl. VAT (see §8). It also settles N7 (site and API on one address) and the
`.nl` item already in the handoff.

Free senders found on 2026-12-13 (vendor pages and reviews; verify before relying on them):

| Sender | Free allowance | GDPR | Notes |
|---|---|---|---|
| **Brevo** (France) | 300 emails/day, API, no card | EU company, EU processing | Our scale needs a few dozen a day. Check its DPA and branding on free mails. |
| Resend (US) | 100/day, 3,000/month | US: DPF/SCCs to check | Sending pauses at the limit, no surprise bill. |
| Cloudflare Email Sending | Free only to *verified* addresses in our own account (since 2026-11-24); sending to anyone needs Workers Paid, $5/month incl. 3,000 | Already our processor | Would mean no extra processor, but not free. Still beta. |

Decided (2026-12-13): **Brevo**, as an EU processor on a free plan, with Cloudflare Email Sending as the
fallback if Brevo's free mails or terms don't fit (costs $5/month).

### Running the sign-in
| | Option | For | Against (to verify) |
|---|---|---|---|
| B1 | **Our own code** on Workers + D1: issue a hashed code, check it, set a session cookie | Smallest, no extra processor, we understand every line | We own the security details (code hashing, tries, expiry, sessions, CSRF) |
| B2 | **A library** (e.g. Better Auth with its email-OTP plugin) on Workers + D1 | Tested security code, sessions handled | A dependency to keep up to date; check it runs on Workers and D1 and how much it stores |
| E | A **hosted** service (e.g. Supabase Auth in an EU region) | Least code | Another processor holding every email address; free projects may pause; lock-in |

Proposal: test **B1 and B2** side by side. E only if both turn out heavy.

Storage for accounts and conversations: **D1** (SQL; one database, easy daily deletion job and
"download my data"), with its EU jurisdiction option if available. A Durable Object per user is the
alternative.

## 7. Test plan
Throwaway pages on `localhost`, never deployed, never against the live chat (each question counts
against the daily limits; the test uses the chat Worker's fakes).

1. **Sending**: send a 6-digit code from Brevo to a Gmail, Outlook.com and a work-style address.
   Does it arrive within 30 seconds, outside spam, and how does a free-plan mail look? (Needs the
   domain, or Brevo's test sending first.)
2. **Sign-in, B1 and B2**: the same flow in each: email → code → signed in → save a conversation →
   sign in on a second browser and see it → "download my data" → "delete my account".
3. **Trial**: 3 anonymous questions, the 4th asks to sign in, the trial conversation moves into the
   account on request.
4. **Retention**: the daily deletion job, with the clock moved forward 31 days.
5. **Measure** for each: steps and time to sign in; works in Safari iOS, Chrome Android and an
   in-app browser (F7); which processors see what (G4, G8); where data is stored (N3); what Worker
   logs contain (G10); cost at 100 and 1,000 users (N1); lines of code to maintain.
6. Write the results here, then an ADR, the contracts, and a privacy statement draft.

## 7b. Results of the local test (2026-12-13)
Both variants were built as local Workers with a local D1 database (`spikes/sign-in/`, not in git),
sharing one test page, a fake chat with the 3-question trial, conversation storage, "download my
data", "delete my account" and the 30-day cleanup. Only sign-in differs. Codes were shown on the
page instead of emailed. A script (`flow.sh`) runs 28 checks against each.

| | B1: our own code | B2: Better Auth 1.7.30 (email-OTP plugin) |
|---|---|---|
| Checks passed | **28 / 28** | 27 / 28 (no limit on codes per address) |
| Code we maintain for sign-in | 90 lines + 4 lines of SQL | 66 lines + generated tables, plus the library |
| Size of the Worker | 14 KB | 1,854 KB (338 KB compressed) |
| Code stored as | HMAC hash | plain text **by default**; hashed after setting `storeOTP: "hashed"` |
| Session token stored as | SHA-256 hash (a database leak gives no usable sessions) | **the token itself** |
| Personal data stored beyond email | none | an empty `name`; per session the **IP address and browser** (user agent), unless IP tracking is off |
| Wrong tries / one use / expiry | 5 / yes / 10 min | 5 / yes / 10 min (after configuration; defaults are 3 and 5 min) |
| Limit on codes per **email address** | yes (5 an hour) | **no**: its limiter counts per IP address (different IPs each get codes), and **switches itself off** when IP tracking is off |
| Expired codes and sessions removed | own cleanup (needed in both) | no built-in cleanup; own cleanup needed |
| Delete account / export / 30-day cleanup | works | works (after using the right delete call) |
| Telemetry | none | off by default (checked in its code) |
| Other | — | needs `nodejs_compat`; the schema CLI that ran says it is "no longer supported" |

Shared findings (both variants):
- The trial is counted per IP address and day on the server, so colleagues on one office network
  share 3 trial questions, like the daily limit today. Clearing the browser does not reset it (F4).
- Code rows for addresses that never signed in must be cleaned up too (G5); first runs kept them.
- Requests from another site and non-JSON form posts are refused (CSRF, N4); one user cannot see or
  overwrite another's conversations; the cookie is `HttpOnly`, `SameSite=Lax`, host-only, and gets
  the `__Host-` name and `Secure` once served over HTTPS.

**Conclusion: B1, our own code.** It met every requirement without workarounds, stores less
personal data (no IP addresses or browser details) and only hashes of codes and sessions, and is
small enough to review line by line. Better Auth's strengths (social logins, passkeys, two-factor,
organisations) are features we decided not to use; for email codes alone it adds a large dependency
whose defaults had to be overridden for security and privacy, and its rate limiting needs IP
tracking that we want to avoid. B1's security-relevant code is in one file and needs its own tests
and a review before going live.

Not tested yet (needs the domain and Brevo): real delivery and spam placement (step 1), phones and
in-app browsers over HTTPS (F7), "sign out everywhere" (F8) and changing the email address (F15).

## 8. Open questions for the owner
1. ~~Domain~~: **`devebe.nl` registered at OVHcloud** (2026-12-13), one personal domain for several projects; this project at **`orchat.devebe.nl`** (site, `/api/*` chat, `/auth/*` sign-in). Owner agreed to about €5 a year. Found: SIDN's own price is €4.38/year excl.
   VAT, so no registrar renews below that; OVHcloud renews at €5.84 excl. VAT (about €7.07 incl.),
   Hostinger €4.99 the first year then €8.99. Cloudflare's at-cost registrar does not offer `.nl`.
   Realistic: about **€7 a year incl. VAT** at OVHcloud. Keep Cloudflare as the DNS (free plan) for
   the email records and the Workers address. SIDN does not publish a private owner's details in
   its public lookup.
2. ~~Sender~~: **Brevo** (2026-12-13). Check its DPA, free-plan branding and EU processing in test step 1.
3. **Reminder email** before an account is deleted after 30 days: yes or no?
4. **Contact address** for the privacy statement (it will be public on the site).
