import { DurableObject } from "cloudflare:workers";
import { database } from "./db.js";
import { route } from "./routes/accounts.js";
import { tick } from "./services/scan.js";
import { ensure, reply, failure } from "./errors.js";
export class Registry extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.db = database(ctx.storage.sql);
  }
  async runScan() {
    await tick(this.db, this.env);
  }
  async fetch(req) {
    try {
      ensure(
        req.method === "POST" &&
          req.headers.get("Content-Type") === "application/json",
        405,
      );
      ensure(
        Number(req.headers.get("Content-Length") ?? 99999) <=
          (new URL(req.url).pathname === "/api/speech" ? 910000 : 8192),
        413,
      );
      const b = await req.json().catch(() => null);
      ensure(b && typeof b === "object" && !Array.isArray(b));
      return reply(
        await route(
          this.db,
          this.env,
          req,
          new URL(req.url).pathname.slice(5),
          b,
        ),
      );
    } catch (e) {
      return failure(e);
    }
  }
}
const registry = (env) => env.STORE.get(env.STORE.idFromName("haq-demo-v1"));
export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(registry(env).runScan());
  },
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/api/health" && req.method === "GET") {
      return reply({ status: "ok", revision: env.RELEASE_SHA || "local" });
    }
    if (url.pathname.startsWith("/api/")) {
      if (req.headers.get("Origin") && req.headers.get("Origin") !== url.origin)
        return reply({}, 403);
      return registry(env).fetch(req);
    }
    if (["/admin", "/admin.html", "/review.js"].includes(url.pathname))
      return new Response("Unavailable", { status: 404 });
    return env.ASSETS.fetch(req);
  },
};
