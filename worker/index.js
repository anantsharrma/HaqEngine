import { recoverSource, seed } from "./services/sources.js";
import { DurableObject } from "cloudflare:workers";
import { audioResponse } from "./services/speech.js";
import { database } from "./db.js";
import { route } from "./routes/accounts.js";
import { tick } from "./services/scan.js";
import { Problem, ensure, reply, failure } from "./errors.js";
import { alertCrash, alertEdgeCrash, crashReport } from "./services/alerts.js";
export class Registry extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.db = database(ctx.storage.sql);
  }
  async runScan() {
    if (this.db.get("seedRevision") !== this.env.RELEASE_SHA) {
      seed(this.db);
      this.db.set("seedRevision", this.env.RELEASE_SHA);
    }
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
      if (!(e instanceof Problem)) {
        console.error("worker-error", "Unexpected failure");
        const report = crashReport({
          kind: "server",
          message: e?.message || String(e),
          stack: e?.stack,
          url: req.url,
        });
        this.ctx.waitUntil(
          alertCrash(this.db, this.env, "server", report).catch(() => false),
        );
      }
      return failure(e);
    }
  }
}
const registry = (env) => env.STORE.get(env.STORE.idFromName("haq-demo-v1"));
export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      registry(env)
        .runScan()
        .catch(async () => {
          await alertEdgeCrash(
            env,
            crashReport({ kind: "scheduler", message: "scan" }),
          ).catch(() => false);
          throw Error("Scheduled scan failed");
        }),
    );
  },
  async fetch(req, env, ctx) {
    try {
      const url = new URL(req.url);
      if (url.pathname === "/api/health" && req.method === "GET") {
        return reply({ status: "ok", revision: env.RELEASE_SHA || "local" });
      }
      if (url.pathname.startsWith("/api/")) {
        if (
          (req.headers.get("Origin") &&
            req.headers.get("Origin") !== url.origin) ||
          req.headers.get("Sec-Fetch-Site") === "cross-site"
        )
          return reply({}, 403);
        return await registry(env).fetch(req);
      }
      if (["/admin", "/admin.html", "/review.js"].includes(url.pathname))
        return new Response("Unavailable", { status: 404 });
      return await env.ASSETS.fetch(req);
    } catch (e) {
      if (!(e instanceof Problem)) {
        console.error("edge-error", "Unexpected failure");
        const report = crashReport({
          kind: "edge",
          message: e?.message || String(e),
          stack: e?.stack,
          url: req.url,
        });
        const alert = alertEdgeCrash(env, report).catch(() => false);
        if (ctx?.waitUntil) ctx.waitUntil(alert);
        else await alert;
      }
      return failure(e);
    }
  },
};
