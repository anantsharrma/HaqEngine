export async function api(path: string, body: unknown = {}, token = "") {
  const r = await fetch("/api/" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(path.startsWith("staff/") ? 105000 : 35000),
  });
  const value = await r.json().catch(() => null);
  if (!r.ok || !value)
    throw Object.assign(Error(value?.error || "Service unavailable"), {
      code: r.status,
    });
  return value;
}
export async function proof(alias: string, pass: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(pass),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const hash = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: 600000,
      salt: enc.encode("haqengine:v1:" + alias),
    },
    key,
    256,
  );
  return Array.from(new Uint8Array(hash), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
