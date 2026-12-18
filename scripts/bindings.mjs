import fs from "node:fs";
const e = process.env;
const keys = ["PROFILE_KEY", "GEMINI_API_KEY", "ADMIN_TOKEN", "VAPID_CONTACT"];
for (const k of [...keys, "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"])
  if (!e[k]?.trim()) throw Error("Missing secret " + k);
if (
  !/^[\w-]{43}=?$/.test(e.PROFILE_KEY) ||
  e.ADMIN_TOKEN.length < 32 ||
  !/^mailto:[^\s@]+@[^\s@]+$/.test(e.VAPID_CONTACT)
)
  throw Error("Check PROFILE_KEY, ADMIN_TOKEN and VAPID_CONTACT formats");
if (e.RESEND_API_KEY && e.EMAIL_FROM) {
  keys.push("RESEND_API_KEY", "EMAIL_FROM");
  if (e.NOTIFY_EMAIL) keys.push("NOTIFY_EMAIL");
} else console.warn("Email sign-in not provisioned by this release");
if (e.SARVAM_API_KEY) keys.push("SARVAM_API_KEY");
fs.writeFileSync(
  process.argv[2],
  JSON.stringify(Object.fromEntries(keys.map((k) => [k, e[k]]))),
  { mode: 0o600 },
);
