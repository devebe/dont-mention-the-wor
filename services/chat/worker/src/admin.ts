import { currentLimits, visitorId } from "./limits";
import { ChatError, type Env, type Limits } from "./types";

export const ADMIN_RESET_PATH = "/api/admin/reset-limits";

/**
 * POST /api/admin/reset-limits (chat-api "Admin: reset limits"): for the site's owner, from a terminal. Sets the
 * caller's daily count back to 0 (and the site's, with {"site": true}). Anything short of the right
 * token answers like an unknown path, so the route cannot be found by trying.
 */
export async function resetLimits(request: Request, env: Env, now = new Date()): Promise<{ reset: string[]; limits: Limits }> {
  const hidden = () => new ChatError("not_found", 404, "not found");
  if (request.method !== "POST" || !(await authorised(request, env.ADMIN_TOKEN))) throw hidden();

  let site = false;
  const text = await request.text();
  if (text.trim()) {
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      throw hidden();
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) throw hidden();
    const { site: wanted, ...rest } = body as Record<string, unknown>;
    if (Object.keys(rest).length > 0 || (wanted !== undefined && typeof wanted !== "boolean")) throw hidden();
    site = wanted === true;
  }

  const visitor = await visitorId(request, env.VISITOR_SALT);
  await env.USAGE.get(env.USAGE.idFromName(`visitor:${visitor}`)).reset();
  if (site) await env.USAGE.get(env.USAGE.idFromName("global")).reset();
  return { reset: site ? ["visitor", "site"] : ["visitor"], limits: await currentLimits(env, request, now) };
}

/** True only when ADMIN_TOKEN is set and the Bearer token equals it. Compares hashes in a fixed
 * number of steps, so the time taken says nothing about how much of a guess was right. */
async function authorised(request: Request, expected: string | undefined): Promise<boolean> {
  if (!expected) return false;
  const match = /^Bearer (.+)$/.exec(request.headers.get("Authorization") ?? "");
  if (!match) return false;
  const [a, b] = await Promise.all([sha256(match[1]), sha256(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}
