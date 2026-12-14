# Workflow: reset-usage-limit

_Give yourself a fresh day's questions on the live chat, for example after testing used them up._

- Owner: the site's owner
- Trigger: manual, when the site says "maximum for today" while you are testing
- Inputs: the `ADMIN_TOKEN` secret of the chat Worker (in your password manager; not in the repo)
- Outputs: your daily count (and with `"site": true` the site's) back to 0

## How it works
The chat counts questions per network (a salted hash of the IP address; chat-api `limits`). The
reset clears the count of **whoever calls it**, so run it from the same network as the browser or
phone you test with (on the same Wi-Fi, your laptop and phone count as one). It cannot reset anyone
else's count. Contract: `docs/contracts/chat-api.md`, "Admin: reset limits".

## First-time setup
```
cd services/chat/worker
openssl rand -hex 32                     # copy it into your password manager
npx wrangler secret put ADMIN_TOKEN      # paste it
```
Without this secret the route does not exist (it answers 404).

## Steps
1. Put the token in your shell for this one command (it stays out of your shell history when the
   line starts with a space, if your shell is set up that way; or use `read -s`):
   ```
   read -s ADMIN_TOKEN
   ```
2. Reset your own count:
   ```
   curl -s -X POST -H "Authorization: Bearer $ADMIN_TOKEN" \
     https://wor-llm-config.raadbijmedezeggenschap.workers.dev/api/admin/reset-limits
   ```
   To reset the whole site's count as well (only when you used up the site's total yourself), add
   `-H "Content-Type: application/json" -d '{"site": true}'`.

## Verification
The response is `{"reset": ["visitor"], "limits": {"visitor": {"used": 0, ...}, ...}}`. Reload
the site: the usage meter shows the full number of questions again.

## Failure handling
- **`404 not_found`**: wrong or missing token, `ADMIN_TOKEN` not set on the Worker, or a chat deployed before the admin route (2026-12-15). Check with `npx wrangler secret list`.
- **Reset worked but the site still refuses**: your browser or phone reaches the chat from a
  different network (mobile data, VPN) than the terminal did. Run the reset from that network.
- **The site's total is used up because the free Workers AI allocation ran out**: resetting the
  count does not give the model more neurons; that allocation resets at 00:00 UTC.
- **Lost the token**: make a new one with the first-time setup; the old one stops working.
