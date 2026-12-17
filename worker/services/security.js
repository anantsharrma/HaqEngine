import { ensure } from "../errors.js";
const enc = new TextEncoder();
export const b64 = (a) =>
  btoa(String.fromCharCode(...new Uint8Array(a)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const bytes = (s) =>
  Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (v) =>
    v.charCodeAt(0),
  );
export const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));
export async function digest(value) {
  return b64(await crypto.subtle.digest("SHA-256", enc.encode(value)));
}
export function security(env) {
  ensure(env.PROFILE_KEY?.length >= 40, 503, "Configure PROFILE_KEY first");
  const raw = bytes(env.PROFILE_KEY);
  ensure(raw.length === 32, 503, "Invalid PROFILE_KEY");
  const key = crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
  const mac = crypto.subtle.importKey(
    "raw",
    raw,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return {
    async sign(s) {
      return b64(await crypto.subtle.sign("HMAC", await mac, enc.encode(s)));
    },
    async seal(id, obj) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData: enc.encode(id) },
        await key,
        enc.encode(JSON.stringify(obj)),
      );
      return b64(iv) + "." + b64(ct);
    },
    async open(id, value) {
      const [iv, ct] = value.split(".");
      return JSON.parse(
        new TextDecoder().decode(
          await crypto.subtle.decrypt(
            { name: "AES-GCM", iv: bytes(iv), additionalData: enc.encode(id) },
            await key,
            bytes(ct),
          ),
        ),
      );
    },
  };
}
export function limit(db, id, max, ms = 60000) {
  const now = Date.now();
  db.run("DELETE FROM limits WHERE expires<=?", now);
  const count = db.run(
    "INSERT INTO limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET hits=hits+1 RETURNING hits",
    id,
    now + ms,
  )[0].hits;
  ensure(count <= max, 429, "Please try again later");
}
