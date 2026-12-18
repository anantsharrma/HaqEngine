import { renderedDirectory } from "./directory.mjs";
// Read public government sources without credentials. Only send the derived
// recovery credential to the fixed HaqEngine origin, with redirects disabled.
import { createHash } from "node:crypto";
import { safeURL } from "../worker/services/sources.js";
const root = "https://haqengine.anantsharrmaa.workers.dev/api/";
const token = createHash("sha256")
  .update("source-recovery-v1:" + process.env.ADMIN_TOKEN)
  .digest("base64url");
async function coverage() {
  const response = await fetch(root + "coverage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error("Cannot read source status");
  return response.json();
}
async function retry(row) {
  let url = safeURL(row.url);
  for (let step = 0; url && step < 4; step++) {
    const res = await fetch(url, {
      redirect: "manual",
      headers: { accept: "text/html,application/xml,application/pdf" },
      signal: AbortSignal.timeout(18000),
    });
    if (res.status >= 300 && res.status < 400) {
      const target = res.headers.get("location");
      await res.body?.cancel();
      url = target && safeURL(target, url);
      continue;
    }
    if (
      !res.ok ||
      !res.body ||
      Number(res.headers.get("content-length")) > 6000000
    )
      return "origin " + res.status;
    const chunks = [];
    let size = 0;
    for await (const part of res.body) {
      size += part.length;
      if (size > 6000000) return "size limit";
      chunks.push(part);
    }
    const stored = await fetch(root + "source-retry", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      headers: {
        Authorization: "Bearer " + token,
        "X-Source": row.url,
        "X-Final": url,
        "Content-Type": "application/octet-stream",
      },
      body: (await renderedDirectory(url)) ?? Buffer.concat(chunks),
    });
    return stored.ok ? "accepted" : "review required " + stored.status;
  }
  return "unapproved redirect";
}
const initial = await coverage();
const failed = initial.sources
  .filter((s) => s.failed)
  .sort((a, b) => a.url.localeCompare(b.url));
const start = failed.length
  ? (Math.floor(Date.now() / 21600000) * 30) % failed.length
  : 0;
const queue = failed.slice(start).concat(failed.slice(0, start)).slice(0, 30);
for (let i = 0; i < queue.length; i += 3) {
  await Promise.all(
    queue.slice(i, i + 3).map(async (row) => {
      const status = await retry(row).catch((e) =>
        e.name === "TimeoutError" ? "timeout" : "connection failed",
      );
      console.log("Source retry", new URL(row.url).hostname, status);
    }),
  );
}
const { sources, count } = await coverage();
console.log(
  "Source snapshot",
  sources.length,
  "tracked",
  sources.filter((s) => s.checked && !s.failed).length,
  "checked",
  sources.filter((s) => s.failed).length,
  "unavailable",
  count,
  "candidates",
);
