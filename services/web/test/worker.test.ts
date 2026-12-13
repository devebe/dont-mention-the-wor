import { describe, expect, it, vi } from "vitest";
import worker, { CANONICAL_HOST } from "../worker/index";

const assets = () => ({ fetch: vi.fn(async () => new Response("page")) });

describe("site worker", () => {
  it("redirects the old workers.dev address to the domain, keeping path and query", async () => {
    const env = { ASSETS: assets() };
    const res = await worker.fetch(new Request("https://chat.raadbijmedezeggenschap.workers.dev/some/path?q=1"), env);
    expect(res.status).toBe(301);
    expect(res.headers.get("Location")).toBe(`https://${CANONICAL_HOST}/some/path?q=1`);
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("serves the files on the domain", async () => {
    const env = { ASSETS: assets() };
    const res = await worker.fetch(new Request(`https://${CANONICAL_HOST}/`), env);
    expect(await res.text()).toBe("page");
    expect(env.ASSETS.fetch).toHaveBeenCalledOnce();
  });
});
