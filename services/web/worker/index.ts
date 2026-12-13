/**
 * The site's Worker (ADR 0012). It serves the built files in dist/, and sends visitors of the old
 * address (chat.raadbijmedezeggenschap.workers.dev) to https://orchat.devebe.nl, path and query
 * kept. The chat itself is not here: Cloudflare routes orchat.devebe.nl/api/* to the chat Worker.
 * Explained in docs/explainers/web.md.
 */
export const CANONICAL_HOST = "orchat.devebe.nl";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.hostname.endsWith(".workers.dev")) {
      url.protocol = "https:";
      url.hostname = CANONICAL_HOST;
      url.port = "";
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
};
