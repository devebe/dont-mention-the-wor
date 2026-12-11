import { DurableObject } from "cloudflare:workers";
import { ChatError, type Env } from "./types";

/**
 * Protects the free Workers AI quota (10,000 neurons a day) in three layers:
 *  1. burst: a few questions per minute per visitor (Cloudflare rate limiting binding);
 *  2. daily, per visitor (Durable Object counter);
 *  3. daily, for the whole site (Durable Object counter), so many visitors together can't use it up.
 * A visitor is a salted hash of their IP address: the address itself is never stored.
 */
export async function enforceLimits(env: Env, request: Request, now = new Date()): Promise<void> {
  const visitor = await visitorId(request, env.VISITOR_SALT);

  const { success } = await env.BURST_LIMIT.limit({ key: visitor });
  if (!success) throw new ChatError("rate_limited", 429, "burst limit", 60);

  const day = now.toISOString().slice(0, 10);
  const untilTomorrow = secondsUntilNextUtcDay(now);

  const mine = env.USAGE.get(env.USAGE.idFromName(`visitor:${visitor}`));
  if (!(await mine.take(day, int(env.DAILY_LIMIT_PER_VISITOR, 20)))) {
    throw new ChatError("daily_limit", 429, "daily limit per visitor", untilTomorrow);
  }
  const everyone = env.USAGE.get(env.USAGE.idFromName("global"));
  if (!(await everyone.take(day, int(env.DAILY_LIMIT_TOTAL, 60)))) {
    throw new ChatError("capacity_reached", 503, "daily limit for the site", untilTomorrow);
  }
}

export async function visitorId(request: Request, salt: string): Promise<string> {
  if (!salt) throw new Error("VISITOR_SALT is not set");
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}|${ip}`));
  return [...new Uint8Array(digest).slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function secondsUntilNextUtcDay(now: Date): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - now.getTime()) / 1000));
}

function int(value: string | undefined, fallback: number): number {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** A counter that resets every UTC day. One instance per visitor, plus one for the whole site. */
export class UsageCounter extends DurableObject<Env> {
  /** Counts one question if today's limit allows it. Returns false (and counts nothing) when it doesn't. */
  async take(day: string, limit: number): Promise<boolean> {
    const stored = await this.ctx.storage.get<{ day: string; count: number }>("usage");
    const count = stored?.day === day ? stored.count : 0;
    if (count >= limit) return false;
    await this.ctx.storage.put("usage", { day, count: count + 1 });
    // A visitor's counter is no use after today: let it remove itself (no IP hashes kept around).
    await this.ctx.storage.setAlarm(Date.now() + secondsUntilNextUtcDay(new Date()) * 1000);
    return true;
  }

  async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}
