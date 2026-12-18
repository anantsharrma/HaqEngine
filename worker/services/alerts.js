import { sendAlert } from "./mail.js";

export function crashReport(input) {
  const kind = ["client", "server", "edge", "scheduler"].includes(input?.kind)
    ? input.kind
    : "error";
  const event = [
    "render-crash",
    "unhandled-rejection",
    "window-error",
  ].includes(input?.event)
    ? input.event
    : kind;
  const ref =
    typeof input?.reference === "string" &&
    /^[A-Z0-9]{6}$/.test(input.reference)
      ? input.reference
      : "";
  const detail =
    typeof input?.message === "string" && /[^\s\x00-\x1f]/.test(input.message);
  return {
    kind,
    message: detail ? event + " failure" + (ref ? " · " + ref : "") : "",
    page: ["/", "/#alerts", "/#staff"].includes(input?.page) ? input.page : "",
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

export function allowAlert(
  db,
  key,
  max = 8,
  windowMs = 600000,
  now = Date.now(),
) {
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
