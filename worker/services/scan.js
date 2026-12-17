import { buildPushHTTPRequest } from "@pushforge/builder";
import { cycle, gates } from "../config.js";
import { assessment, valid } from "../../src/services/catalog.ts";
import { ensure } from "../errors.js";
import { b64, security } from "./security.js";
import { discover } from "./sources.js";
export function reviewed(db) {
  return db
    .run("SELECT * FROM candidates WHERE rules IS NOT NULL ORDER BY url")
    .map((r) => ({ ...r, rules: JSON.parse(r.rules) }));
}
export function approve(db, { url, rules }) {
  ensure(db.run("SELECT title FROM candidates WHERE url=?", url)[0]);
  ensure(
    rules &&
      typeof rules === "object" &&
      Object.keys(rules).length &&
      Object.entries(rules).every(
        ([k, p]) =>
          Array.isArray(p) &&
          p.length === 2 &&
          p.every((n) => typeof n === "number" && valid(k, String(n))) &&
          p[0] <= p[1],
      ),
  );
  db.run(
    "UPDATE candidates SET rules=?, rev=rev+1 WHERE url=?",
    JSON.stringify(rules),
    url,
  );
  db.set("pending:" + url, "");
  db.run("UPDATE watch SET changed=0 WHERE url=?", url);
  db.run("UPDATE accounts SET due=0 WHERE vault IS NOT NULL");
}
export async function vapid(db, sec) {
  if (!db.get("key")) {
    const pair = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"],
    );
    const priv = await sec.seal(
      "vapid",
      await crypto.subtle.exportKey("jwk", pair.privateKey),
    );
    const pub = b64(await crypto.subtle.exportKey("raw", pair.publicKey));
    if (!db.get("key")) {
      db.set("key", pub);
      db.set("priv", priv);
    }
  }
  return db.get("key");
}
export function subscription(s) {
  ensure(
    s &&
      typeof s.endpoint === "string" &&
      gates.some((g) => s.endpoint.startsWith(g + "/")) &&
      s.endpoint.length < 2000 &&
      /^[\w-]{87}$/.test(s.keys?.p256dh) &&
      /^[\w-]{22}$/.test(s.keys?.auth),
  );
  return {
    endpoint: s.endpoint,
    keys: { auth: s.keys.auth, p256dh: s.keys.p256dh },
  };
}
export async function notify(db, sec, env, row) {
  const sub = subscription(await sec.open("push:" + row.id, row.subscription));
  const { endpoint, headers, body } = await buildPushHTTPRequest({
    subscription: sub,
    privateJWK: await sec.open("vapid", db.get("priv")),
    message: {
      payload: { title: "HaqEngine", body: "Review your updates" },
      adminContact: env.VAPID_CONTACT,
    },
  });
  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body,
    redirect: "manual",
    signal: AbortSignal.timeout(7000),
  });
  if ([404, 410].includes(res.status))
    db.run(
      "UPDATE accounts SET pending=0,subscription=NULL,endpoint=NULL WHERE endpoint=?",
      row.endpoint,
    );
  else if (res.ok)
    db.run("UPDATE accounts SET pending=0 WHERE endpoint=?", row.endpoint);
}
export async function scan(db, sec, row, facts, now = Date.now()) {
  const prev = row.vault
    ? await sec.open(row.id, row.vault)
    : { matches: [], inbox: [] };
  const f = facts ?? prev.facts;
  const { matches: results, complete } = assessment(f, reviewed(db));
  const revisions = new Map(
    db
      .run(
        "SELECT owner,max(changed) stamp FROM watch WHERE changed>0 GROUP BY owner",
      )
      .map((x) => [x.owner, x.stamp]),
  );
  const matches = results.map(
    (r) =>
      r.url +
      "#" +
      r.rev +
      (revisions.has(r.url) ? "@" + revisions.get(r.url) : ""),
  );
  const fresh = results
    .filter((r, i) => !prev.matches.includes(matches[i]))
    .map((r) => ({
      title: r.title,
      url: r.url,
      at: now,
      sourceChange: revisions.has(r.url),
    }));
  const retained = new Map(prev.inbox.map((item) => [item.url, item]));
  const current = results.flatMap((r) =>
    retained.has(r.url) && !fresh.some((item) => item.url === r.url)
      ? [retained.get(r.url)]
      : [],
  );
  const data = {
    facts: f,
    complete,
    matches,
    inbox: [...fresh, ...current].sort((a, b) => b.at - a.at).slice(0, 20),
  };
  const encrypted = await sec.seal(row.id, data);
  const updated = db.run(
    "UPDATE accounts SET vault=?,checked=?,due=?,pending=CASE WHEN ? AND subscription IS NOT NULL THEN 1 ELSE pending END WHERE id=? AND vault IS ? RETURNING id",
    encrypted,
    now,
    now + cycle,
    facts == null && row.due > 0 && row.due <= now ? 1 : fresh.length,
    row.id,
    row.vault,
  );
  ensure(updated.length, 409, "Profile changed. Sign in again.");
  return { ...data, checked: now, due: now + cycle };
}
export async function tick(db, env) {
  const sec = security(env),
    now = Date.now();
  db.run("DELETE FROM challenges WHERE expires<=?", now);
  db.run("DELETE FROM limits WHERE expires<=?", now);
  db.run("DELETE FROM sessions WHERE expires<=?", now);
  if (
    now - Number(db.get("last") || 0) >= cycle ||
    db.run("SELECT 1 FROM watch WHERE due<=? LIMIT 1", now).length
  )
    await discover(db);
  for (const row of db.run(
    "SELECT * FROM accounts WHERE due<=? AND vault IS NOT NULL ORDER BY due LIMIT 10",
    now,
  )) {
    try {
      await scan(db, sec, row, null, now);
    } catch {
      db.set("scanError", now);
    }
  }
  for (const row of db.run(
    "SELECT * FROM accounts WHERE pending=1 AND subscription IS NOT NULL LIMIT 10",
  )) {
    try {
      await notify(db, sec, env, row);
    } catch {
      db.set("pushError", now);
    }
  }
}
