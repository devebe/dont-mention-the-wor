# Workflow: manage the domain `devebe.nl`

- Owner: the site owner (registrar and Cloudflare accounts are theirs; Claude can check, not change).
- Trigger: once at setup (done 2026-12-13); yearly renewal; any change to DNS, email or addresses.
- Inputs: OVHcloud account (registrar), Cloudflare account (DNS, Workers), Brevo account (sending).
- Outputs: `devebe.nl` resolving through Cloudflare; this project at `orchat.devebe.nl`.

`devebe.nl` is one personal domain for several projects; each project gets a subdomain. This
project: `orchat.devebe.nl`. Requirements: `docs/requirements/accounts-and-sign-in.md`.

| Part | Where | Cost |
|---|---|---|
| Registration | OVHcloud, owner registered as a private person (SIDN hides a private owner's details) | about €7/year incl. VAT after the first year |
| DNS | Cloudflare, Free plan | free |
| Site and chat | Cloudflare Workers `chat` and `wor-llm-config`, on `orchat.devebe.nl` | free |
| Incoming mail (`privacy@…`) | Cloudflare Email Routing, forwarded to the owner's own inbox | free |
| Outgoing mail (sign-in codes) | Brevo, free plan (300/day) | free |

## Steps

### A. Setup (done 2026-12-13)
1. Register `devebe.nl` at OVHcloud. Decline every extra (web hosting, Zimbra, SSL, DNS options).
   Turn on **automatic renewal**.
2. Cloudflare → Add a domain → `devebe.nl`, Free plan. Bot settings chosen: Search allow, Training
   block, Agents allow, Bot Preference Sync on. Delete any imported OVHcloud placeholder records.
3. OVHcloud → Web Cloud → Domain names → `devebe.nl`: **DNSSEC off first**, then DNS servers →
   replace with the two `*.ns.cloudflare.com` names Cloudflare gives.
4. Wait for Cloudflare's "active" email (minutes to a few hours).
5. Optional, after active: Cloudflare → DNS → Settings → enable DNSSEC; copy the DS record into
   OVHcloud's DNSSEC section.

### B. Project addresses (each change shown to the owner before it is applied)
6. Site and chat on `orchat.devebe.nl` (ADR 0012, configured in both `wrangler.jsonc` files): deploy
   the site first (`deploy-web.md`), then the chat (`deploy-chat-worker.md`).
7. The old `chat.raadbijmedezeggenschap.workers.dev` redirects to `orchat.devebe.nl` (site Worker code).
8. Email Routing: enable for `devebe.nl`, forward `privacy@devebe.nl` to the owner's inbox.
9. Brevo (records added 2026-12-14): Settings → Senders, Domains & Dedicated IPs → Domains → add
   `orchat.devebe.nl`. Setup method: **Individual DNS records**, not "Brevo-managed setup" (that
   delegates part of the DNS to Brevo with NS records; keep all records in Cloudflare). The branded
   subdomain is for tracking links and images; the code mails have no links, so it is not needed.
   Add the records Brevo lists in Cloudflare DNS, **DNS only** (grey cloud), then Authenticate in Brevo:

   | Type | Name | Value |
   |---|---|---|
   | TXT | `orchat` | `brevo-code:…` (proves ownership) |
   | CNAME | `brevo1._domainkey.orchat` | `b1.orchat-devebe-nl.dkim.brevo.com` (DKIM) |
   | CNAME | `brevo2._domainkey.orchat` | `b2.orchat-devebe-nl.dkim.brevo.com` (DKIM) |
   | TXT | `_dmarc.orchat` | `v=DMARC1; p=none; rua=mailto:rua@dmarc.brevo.com` |

   No SPF record: Brevo did not list one; mail passes DMARC through DKIM. `p=none` only monitors;
   after a few weeks of good delivery consider `p=quarantine`. The DMARC reports go to Brevo
   (counts per sending server, no message content).
   Then add the sender `noreply@orchat.devebe.nl` and create an API key (SMTP & API → API keys).
   The key is never pasted into chats or files: it becomes a Worker secret
   (`npx wrangler secret put BREVO_API_KEY`) when the accounts Worker is deployed.

### C. Yearly
10. A month before the renewal date: check OVHcloud shows automatic renewal on and the payment
    method is valid. An expired `.nl` stops the site and sign-in mail; restoring it costs ~€60.

## Verification
- Registry: `curl -s https://rdap.sidn.nl/domain/devebe.nl` lists two `*.ns.cloudflare.com`
  nameservers and status `active`; `dig +short NS devebe.nl @1.1.1.1` gives the same.
- Cloudflare shows the domain **Active**.
- Brevo records: `dig +short TXT orchat.devebe.nl @1.1.1.1` shows the `brevo-code`;
  `dig +short TXT brevo1._domainkey.orchat.devebe.nl @1.1.1.1` (and `brevo2`) ends in a
  `k=rsa;p=…` key; `dig +short TXT _dmarc.orchat.devebe.nl @1.1.1.1` shows the DMARC policy.
  The site and `https://orchat.devebe.nl/api/limits` still answer (the records must not touch them).
- After B: `https://orchat.devebe.nl` loads the site; a question works; a test mail to
  `privacy@devebe.nl` arrives; Brevo shows the domain authenticated and a test code lands outside spam.

## Failure handling
- Domain stops resolving right after a nameserver change: DNSSEC was probably still on at OVHcloud
  with no matching DS record. Turn it off at OVHcloud, wait an hour.
- RDAP still shows `ovh.net` nameservers hours after the change: check OVHcloud's task list for the
  domain; open a support ticket with the domain name.
- Sign-in mails in spam: check the Brevo records in Cloudflare are "DNS only" and Brevo shows the
  domain authenticated; if an SPF record is ever added, there must be only one per name.
