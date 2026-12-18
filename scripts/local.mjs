import fs from "node:fs";
import { randomBytes } from "node:crypto";
const path = ".env";
let content = fs.existsSync(path) ? fs.readFileSync(path, "utf8") : "";
for (const key of [
  "PROFILE_KEY",
  "ADMIN_TOKEN",
  "GEMINI_API_KEY",
  "VAPID_CONTACT",
  "SARVAM_API_KEY",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "NOTIFY_EMAIL",
]) {
  const line = new RegExp("^" + key + "=([^\\r\\n]*)", "m");
  const match = content.match(line);
  if (match?.[1]?.trim()) continue;
  const value =
    key === "PROFILE_KEY" || key === "ADMIN_TOKEN"
      ? randomBytes(32).toString("base64url")
      : "";
  if (match) content = content.replace(line, key + "=" + value);
  else
    content +=
      (content && !content.endsWith("\n") ? "\n" : "") +
      key +
      "=" +
      value +
      "\n";
}
fs.writeFileSync(path, content, { mode: 0o600 });
console.log(
  "Private .env ready. Add GEMINI_API_KEY and VAPID_CONTACT locally if desired.",
);
