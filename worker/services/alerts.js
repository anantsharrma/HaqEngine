import { sendAlert } from "./mail.js";

const clip = (value, max) =>
  typeof value === "string"
    ? value
        .replace(/[\u0000-\u0008\u000b-\u001f]/g, " ")
        .trim()
        .slice(0, max)
    : "";

export function crashReport(input) {
  const input_ = input && typeof input === "object" ? input : {};
  return {
    kind: clip(input_.kind, 40) || "error",
    message: clip(input_.message, 400),
    source: clip(input_.source, 240),
    page: clip(input_.page, 240),
    url: clip(input_.url, 240),
    stack: clip(input_.stack, 1200),
  };
}

export function formatCrash(report, extra = {}) {
  return [
    "Kind: " + report.kind,
    "Message: " + report.message,
    report.page ? "Page: " + report.page : "",
    report.source ? "Source: " + report.source : "",
    report.url ? "URL: " + report.url : "",
    extra.revision ? "Revision: " + extra.revision : "",
    extra.origin ? "Origin: " + extra.origin : "",
    report.stack ? "Stack:\n" + report.stack : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function allowAlert(db, key, max = 8, windowMs = 600000, now = Date.now()) {
  try {
    db.run("DELETE FROM limits WHERE expires<=?", now);
    const row = db.run(
      "INSERT INTO limits(id,hits,expires) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET hits=hits+1 RETURNING hits",
      key,
      now + windowMs,
    )[0];
    return !!row && row.hits <= max;
  } catch {
    return false;
  }
}

export function alertCrash(db, env, kind, report, options = {}) {
  if (!allowAlert(db, "alert:" + kind, options.max, options.windowMs))
    return Promise.resolve(false);
  return sendAlert(
    env,
    "HaqEngine crash alert: " + report.message.slice(0, 80),
    formatCrash(report, {
      revision: env.RELEASE_SHA,
      origin: report.kind === "client" ? "Visitor browser" : "Worker runtime",
    }),
  );
}

let edgeAlertAt = 0;
export function alertEdgeCrash(env, report, now = Date.now()) {
  if (now - edgeAlertAt < 60000) return Promise.resolve(false);
  edgeAlertAt = now;
  return sendAlert(
    env,
    "HaqEngine edge crash: " + report.message.slice(0, 80),
    formatCrash(report, {
      revision: env.RELEASE_SHA,
      origin: "Worker edge runtime",
    }),
  );
}
