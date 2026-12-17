import { recoverSource } from "./services/sources.js";
import { DurableObject } from "cloudflare:workers";
import { audioResponse } from "./services/speech.js";
import { database, migrateAccounts } from "./db.js";
import { route } from "./routes/accounts.js";
import { tick } from "./services/scan.js";
import { ensure, reply, failure } from "./errors.js";
export class Registry extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.db = database(ctx.storage.sql);
    if (env.RESET_RELEASE && env.RESET_RELEASE === env.RELEASE_SHA)
      ctx.storage.transactionSync(() =>
        migrateAccounts(this.db, env.RELEASE_SHA),
      );
  }
  async migrationVerified() {
    return this.db.get("accounts:voice-launch-v1") === this.env.RELEASE_SHA;
  }
  async runScan() {
    if (!this.db.get("watchInitialized")) {
      this.db.set("last", 0);
      this.db.set("watchInitialized", 1);
    }
    await tick(this.db, this.env);
  }
  async fetch(req) {
    try {
      if (new URL(req.url).pathname === "/api/source-retry")
        return reply(await recoverSource(this.db, this.env, req));
      if (req.method === "GET" && new URL(req.url).pathname === "/api/audio") {
        ensure(
          !["cross-site", "same-site"].includes(
            req.headers.get("Sec-Fetch-Site"),
          ),
          403,
        );
        return await audioResponse(this.db, this.env, req);
      }
      ensure(
        req.method === "POST" &&
          req.headers.get("Content-Type") === "application/json",
        405,
      );
      ensure(
        Number(req.headers.get("Content-Length") ?? 99999) <=
          (["/api/speech", "/api/guest-speech"].includes(
            new URL(req.url).pathname,
          )
            ? 910000
            : 8192),
        413,
      );
      const b = await req.json().catch(() => null);
      ensure(b && typeof b === "object" && !Array.isArray(b));
      if (
        req.headers.has("CF-Ray") &&
        new URL(req.url).pathname === "/api/coverage" &&
        !this.db.get("watchInitialized")
      ) {
        this.ctx.waitUntil(this.runScan());
      }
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
      if (env.RESET_RELEASE && env.RESET_RELEASE === env.RELEASE_SHA)
        return reply({
          status: "ok",
          revision: env.RELEASE_SHA,
          migration: await registry(env).migrationVerified(),
        });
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
