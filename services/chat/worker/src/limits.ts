import { DurableObject } from "cloudflare:workers";
import { ChatError, type Env, type Limits } from "./types";

/**
 * Protects the free Workers AI quota (10,000 neurons a day) in three layers:
 *  1. burst: a few questions per minute per visitor (Cloudflare rate limiting binding);
 *  2. daily, per visitor (Durable Object counter);
 *  3. daily, for the whole site (Durable Object counter), so many visitors together can't use it up.
 * A visitor is a salted hash of their IP address: the address itself is never stored.
 * The daily counts are reported back (chat-api `limits`) so users can see what is left.
 */
export async function enforceLimits(env: Env, request: Request, now = new Date()): Promise<Limits> {
  const visitor = await visitorId(request, env.VISITOR_SALT);

  const { success } = await env.BURST_LIMIT.limit({ key: visitor });
  if (!success) throw new ChatError("rate_limited", 429, "burst limit", 60);

  const day = utcDay(now);
  const untilTomorrow = secondsUntilNextUtcDay(now);
  const visitorLimit = int(env.DAILY_LIMIT_PER_VISITOR, 20);
  const siteLimit = int(env.DAILY_LIMIT_TOTAL, 60);
  const mine = counter(env, `visitor:${visitor}`);
  const everyone = counter(env, "global");

  const own = await mine.take(day, visitorLimit);
  if (!own.allowed) {
    const limits = report(env, now, own.used, visitorLimit, await everyone.peek(day), siteLimit);
    throw new ChatError("daily_limit", 429, "daily limit per visitor", untilTomorrow, limits);
  }
  const site = await everyone.take(day, siteLimit);
  const limits = report(env, now, own.used, visitorLimit, site.used, siteLimit);
  if (!site.allowed) throw new ChatError("capacity_reached", 503, "daily limit for the site", untilTomorrow, limits);
  return limits;
}

/** Today's counts without counting anything (GET /api/limits). */
export async function currentLimits(env: Env, request: Request, now = new Date()): Promise<Limits> {
  const visitor = await visitorId(request, env.VISITOR_SALT);
  const day = utcDay(now);
  const [own, site] = await Promise.all([counter(env, `visitor:${visitor}`).peek(day), counter(env, "global").peek(day)]);
  return report(env, now, own, int(env.DAILY_LIMIT_PER_VISITOR, 20), site, int(env.DAILY_LIMIT_TOTAL, 60));
}

function report(env: Env, now: Date, visitorUsed: number, visitorLimit: number, siteUsed: number, siteLimit: number): Limits {
  return {
    visitor: { used: visitorUsed, limit: visitorLimit },
    site: { used: siteUsed, limit: siteLimit },
    per_minute: int(env.PER_MINUTE_LIMIT, 4),
    resets_at: nextUtcMidnight(now),
  };
}

function counter(env: Env, name: string) {
  return env.USAGE.get(env.USAGE.idFromName(name));
}

export async function visitorId(request: Request, salt: string): Promise<string> {
  if (!salt) throw new Error("VISITOR_SALT is not set");
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}|${ip}`));
  return [...new Uint8Array(digest).slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export function nextUtcMidnight(now: Date): string {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return new Date(next).toISOString().replace(".000Z", "Z");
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
  /** Counts one question if today's limit allows it. When it doesn't, counts nothing.
   * Returns whether it was allowed and today's count afterwards. */
  async take(day: string, limit: number): Promise<{ allowed: boolean; used: number }> {
    const count = await this.peek(day);
    if (count >= limit) return { allowed: false, used: count };
    await this.ctx.storage.put("usage", { day, count: count + 1 });
    // A visitor's counter is no use after today: let it remove itself (no IP hashes kept around).
    await this.ctx.storage.setAlarm(Date.now() + secondsUntilNextUtcDay(new Date()) * 1000);
    return { allowed: true, used: count + 1 };
  }

  /** Today's count, without counting. */
  async peek(day: string): Promise<number> {
    const stored = await this.ctx.storage.get<{ day: string; count: number }>("usage");
    return stored?.day === day ? stored.count : 0;
  }

  /** Today's count back to 0 (admin reset, chat-api "Admin: reset limits"). */
  async reset(): Promise<void> {
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}
