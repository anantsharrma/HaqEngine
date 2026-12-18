import { ensure } from "../errors.js";

export const addressPattern =
  /^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const app = "https://haqengine.anantsharrmaa.workers.dev";
export function mailReady(env) {
  return (
    !!env.RESEND_API_KEY &&
    typeof env.EMAIL_FROM === "string" &&
    addressPattern.test(env.EMAIL_FROM)
  );
}

export function template(code) {
  const subject = code
    ? "Your HaqEngine sign-in code"
    : "You signed in to HaqEngine";
  const paragraphs = code
    ? [
        "Enter this code in the browser where you requested it. It expires in 10 minutes.",
        "Never share this code. If you did not request it, ignore this email.",
      ]
    : [
        "You signed in on " + new Date().toUTCString() + ".",
        "Enable push notifications for future scheme updates. Open Alerts, choose Enable push and allow notifications on your device. Choose Save & monitor to check your confirmed answers every 72 hours. You can turn alerts off at any time.",
        "Your HaqEngine guide",
        "Eligibility — Type or speak in English, Hindi, Marathi or Gujarati. Review each answer before confirming. Voice requires local device support.",
        "Schemes — Check potential matches, answer follow-up questions and visit official portals to apply. Departments decide eligibility.",
        "Documents — Review extracted text on your device and prepare supported drafts. Use sample files during preview.",
        "Install the app from your browser menu or use Add to Home Screen. Sign in again to see saved results. If this sign-in was unexpected, secure your mailbox and sign in again to replace the active session.",
      ];
  const action = code ? "" : app + "/#alerts";
  const body = paragraphs
    .map(
      (p, i) =>
        '<p style="margin:16px 0">' +
        p +
        "</p>" +
        (i === 0
          ? code
            ? '<div style="font-size:32px;letter-spacing:6px;text-align:center;background:#edf2ff;padding:16px">' +
              code +
              "</div>"
            : ""
          : "") +
        (i === 1 && action
          ? '<a href="' +
            action +
            '" style="display:inline-block;background:#2444cc;color:white;padding:12px 20px;border-radius:8px;text-decoration:none">Open Alerts</a>'
          : ""),
    )
    .join("");
  return {
    subject,
    text: [subject, code, ...paragraphs, action].filter(Boolean).join("\n\n"),
    html:
      '<!doctype html><html lang="en"><body style="background:#f4f6fb;padding:16px"><div style="max-width:540px;margin:auto;background:#fff;padding:28px;border-radius:14px;font:16px/1.55 Arial,sans-serif;color:#172642"><strong style="color:#2444cc">HaqEngine</strong><h1 style="font-size:24px">' +
      subject +
      "</h1>" +
      body +
      "</div></body></html>",
  };
}
export async function deliver(env, to, code) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: "Bearer " + env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "HaqEngine <" + env.EMAIL_FROM + ">",
      to: [to],
      ...template(code),
    }),
  });
  ensure(response.ok, 503, "Email delivery unavailable. Try again later.");
}
export function alertRecipient(env) {
  if (
    typeof env.NOTIFY_EMAIL === "string" &&
    addressPattern.test(env.NOTIFY_EMAIL)
  )
    return env.NOTIFY_EMAIL;
  if (typeof env.EMAIL_FROM === "string" && addressPattern.test(env.EMAIL_FROM))
    return env.EMAIL_FROM;
  return "";
}
export async function sendAlert(env, subject, text) {
  if (!mailReady(env)) return false;
  const to = alertRecipient(env);
  if (!to) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "HaqEngine Alerts <" + env.EMAIL_FROM + ">",
        to: [to],
        subject: String(subject).slice(0, 150),
        text: String(text).slice(0, 4000),
      }),
    });
    if (!response.ok) console.error("Alert email rejected", response.status);
    return response.ok;
  } catch (e) {
    console.error("Alert email failed", e?.message || e);
    return false;
  }
}
