import { security, digest, random, limit } from "../services/security.js";
import {
  reviewed,
  scan,
  subscription,
  vapid,
  discover,
  approve,
} from "../services/scan.js";
import { extract, summarize } from "../services/assistant.js";
import { valid } from "../../src/services/catalog.ts";
import { ensure } from "../errors.js";

export async function route(db, env, request, path, b) {
  const sec = security(env),
    now = Date.now();
  const ip = await sec.sign(
    "ip:" + (request.headers.get("CF-Connecting-IP") || "local"),
  );
  limit(db, ip, 80);
  const auth = request.headers.get("Authorization") || "";
  if (path.startsWith("staff/")) {
    limit(db, "staff" + ip, 10);
    ensure(
      env.ADMIN_TOKEN?.length >= 24 &&
        (await digest(auth)) === (await digest("Bearer " + env.ADMIN_TOKEN)),
      403,
      "Access denied",
    );
    if (path === "staff/summary") {
      ensure(typeof b.url === "string" && db.get("excerpt:" + b.url), 404);
      return { summary: await summarize(env, db.get("excerpt:" + b.url)) };
    }
    if (path === "staff/discover") await discover(db);
    else if (path === "staff/approve") approve(db, b);
    else ensure(path === "staff/list", 404);
    return {
      report: JSON.parse(db.get("report") || "[]"),
      rows: db.run("SELECT * FROM candidates LIMIT 50"),
      last: db.get("last"),
    };
  }
  if (["register", "login"].includes(path)) {
    limit(db, "auth" + ip, 15);
    ensure(
      typeof b.alias === "string" &&
        /^[a-z0-9_-]{3,32}$/.test(b.alias) &&
        typeof b.proof === "string" &&
        /^[a-f0-9]{64}$/.test(b.proof),
    );
    const id = await sec.sign("alias:" + b.alias),
      verifier = await sec.sign("password:" + id + ":" + b.proof);
    if (path === "register") {
      ensure(
        db.run("SELECT count(*) n FROM accounts")[0].n < 100,
        429,
        "Demo full",
      );
      ensure(
        db.run(
          "INSERT OR IGNORE INTO accounts(id,verifier) VALUES(?,?) RETURNING id",
          id,
          verifier,
        ).length,
        409,
        "Choose another alias",
      );
    }
    const row = db.run("SELECT * FROM accounts WHERE id=?", id)[0];
    ensure(row?.verifier === verifier, 401, "Check alias and password");
    const token = random(),
      hash = await digest(token);
    db.run("DELETE FROM sessions WHERE account=?", id);
    db.run("INSERT INTO sessions VALUES(?,?,?)", hash, id, now + 3600000);
    return {
      token,
      ai: !!env.GEMINI_API_KEY,
      extras: reviewed(db),
      profile: row.vault ? await sec.open(id, row.vault) : null,
      due: row.due,
      checked: row.checked,
      push: !!row.subscription,
      key: env.VAPID_CONTACT ? await vapid(db, sec) : null,
    };
  }
  ensure(auth.startsWith("Bearer "), 401, "Sign in again");
  const hash = await digest(auth.slice(7));
  const row = db.run(
    "SELECT a.* FROM accounts a JOIN sessions s ON a.id=s.account WHERE token=? AND expires>?",
    hash,
    now,
  )[0];
  ensure(row, 401, "Sign in again");
  if (path === "assistant") {
    limit(db, "ai" + row.id, 12);
    limit(db, "quota", 150, 86400000);
    return extract(env, b);
  }
  if (path === "save") {
    const f = b.facts;
    ensure(
      f &&
        valid("age", f.age) &&
        Object.entries(f).every(([k, v]) => valid(k, v)) &&
        (!f.family || !f.children || +f.children < +f.family),
      400,
      "Check age, household size and answers",
    );
    return scan(db, sec, row, f);
  }
  if (path === "rescan") {
    ensure(row.vault, 400, "Save answers first");
    return { ...(await scan(db, sec, row)), extras: reviewed(db) };
  }
  if (path === "test-push") {
    ensure(row.subscription, 400, "Enable push first");
    limit(db, "test:" + row.id, 2, 600000);
    db.run("UPDATE accounts SET pending=1 WHERE id=?", row.id);
    return { ok: true };
  }
  if (path === "push") {
    if (!b.subscription)
      db.run(
        "UPDATE accounts SET subscription=NULL,endpoint=NULL,pending=0 WHERE id=?",
        row.id,
      );
    else {
      ensure(env.VAPID_CONTACT, 503);
      const sub = subscription(b.subscription),
        endpoint = await digest(sub.endpoint);
      const payload = await sec.seal("push:" + row.id, sub);
      db.run(
        "UPDATE accounts SET subscription=NULL,endpoint=NULL,pending=0 WHERE endpoint=?",
        endpoint,
      );
      db.run(
        "UPDATE accounts SET subscription=?,endpoint=? WHERE id=?",
        payload,
        endpoint,
        row.id,
      );
    }
    return { ok: true };
  }
  if (path === "logout" || path === "delete") {
    db.run("DELETE FROM sessions WHERE account=?", row.id);
    if (path === "delete") db.run("DELETE FROM accounts WHERE id=?", row.id);
    return { ok: true };
  }
  ensure(false, 404);
}
