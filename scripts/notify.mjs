// Send a failure alert email (Resend) and write a job summary when CI or CD fails.
// Never prints secret values. Exits 0 after reporting so it cannot mask the real failure status.
import fs from "node:fs";

const e = process.env;
const dry = process.argv.includes("--dry-run");
const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const stage = (e.NOTIFY_STAGE || e.GITHUB_WORKFLOW || "Pipeline").trim();
const status = (e.NOTIFY_STATUS || "failure").trim();
const sha = (e.GITHUB_SHA || "").trim();
const short = sha ? sha.slice(0, 7) : "unknown";
const repo = e.GITHUB_REPOSITORY || "";
const ref = e.GITHUB_REF_NAME || "";
const workflow = e.GITHUB_WORKFLOW || stage;
const server = e.GITHUB_SERVER_URL || "https://github.com";
const runUrl =
  repo && e.GITHUB_RUN_ID
    ? `${server}/${repo}/actions/runs/${e.GITHUB_RUN_ID}`
    : "";
const detail = (e.NOTIFY_DETAIL || "").trim();
const prev = (e.NOTIFY_PREV || "").trim();
const rolledBack = e.NOTIFY_ROLLED_BACK === "1";
let needs = {};
try {
  needs = JSON.parse(e.NOTIFY_NEEDS || "{}");
} catch {
  needs = {};
}
const failed = Object.entries(needs)
  .filter(([, r]) => r && ["failure", "cancelled"].includes(r.result))
  .map(([name]) => name);

const lines = [];
lines.push(`Workflow: ${workflow}`);
lines.push(`Stage: ${stage}`);
if (repo) lines.push(`Repository: ${repo}`);
if (ref) lines.push(`Branch: ${ref}`);
if (sha) lines.push(`Commit: ${sha}`);
if (failed.length) lines.push(`Failed jobs: ${failed.join(", ")}`);
if (runUrl) lines.push(`Run: ${runUrl}`);
if (detail) lines.push(`Details:\n${detail}`);
if (rolledBack) {
  lines.push(
    prev
      ? `Production was automatically rolled back to the last verified deployment (${prev.slice(0, 7)}). The live site is serving that revision.`
      : "Production was automatically rolled back to the last verified deployment.",
  );
} else if (stage.toUpperCase().includes("CD") || stage.toUpperCase().includes("PRODUCTION")) {
  lines.push(
    "Production was NOT updated. The previous deployment remains live.",
  );
}
lines.push("");
lines.push(
  rolledBack
    ? "Action: inspect the failed run above before promoting this commit again."
    : "Action: open the run above, fix the failure, and push again. The CI pipeline is not working properly until this is green.",
);

const subject = rolledBack
  ? `[HaqEngine] Production rolled back to ${prev ? prev.slice(0, 7) : "previous"} after ${short} failed verification`
  : `[HaqEngine] ${stage} failed on ${ref || repo} (${short})`;
const text = lines.join("\n");
const html =
  `<h2>${esc(subject)}</h2><pre style="font:14px/1.5 ui-monospace,monospace;white-space:pre-wrap">${esc(text)}</pre>` +
  (runUrl ? `<p><a href="${esc(runUrl)}">Open the workflow run</a></p>` : "");

const recipient = (e.NOTIFY_EMAIL || e.EMAIL_FROM || "").trim();
const from = (e.EMAIL_FROM || "").trim();
const key = (e.RESEND_API_KEY || "").trim();

let note;
if (dry) {
  note = `Notify dry-run\nSubject: ${subject}\nTo: ${recipient || "(unset)"}\n\n${text}`;
  console.log(note);
} else {
  try {
    if (e.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(
        e.GITHUB_STEP_SUMMARY,
        `### ${subject}\n\n${lines.join("\n\n")}\n\n`,
      );
    }
  } catch (err) {
    console.warn("Could not write step summary:", err?.message || err);
  }
  if (!key || !from || !recipient) {
    const missing = [
      !key && "RESEND_API_KEY",
      !from && "EMAIL_FROM",
      !recipient && "NOTIFY_EMAIL/EMAIL_FROM",
    ]
      .filter(Boolean)
      .join(", ");
    console.warn(`Failure email skipped (missing ${missing}). ${subject}`);
  } else {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        redirect: "manual",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, to: [recipient], subject, text, html }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        console.error("Failure email rejected", response.status);
      } else {
        console.log(`Failure email sent: ${subject}`);
      }
    } catch (err) {
      console.error("Failure email could not be sent:", err?.message || err);
    }
  }
}
