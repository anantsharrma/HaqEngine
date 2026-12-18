import { changedTopics } from "../services/changes.js";
import { profileValue } from "../../src/services/profile.ts";
import {
  discover,
  report,
  candidateSearch,
  verifyOwner,
} from "../services/sources.js";
import { transcribe, readPrompt, speakFollowup } from "../services/speech.js";
import { session } from "../services/session.js";
import { emailRoute } from "./email.js";
import { security, digest, limit } from "../services/security.js";
import { reviewed, scan, subscription, approve } from "../services/scan.js";
import { extract, summarize } from "../services/assistant.js";
import { valid, validFocus } from "../../src/services/catalog.ts";
import { ensure } from "../errors.js";
import { alertCrash, crashReport } from "../services/alerts.js";

export async function route(db, env, request, path, b) {
  const sec = security(env),
    now = Date.now();
  const ip = await sec.sign(
    "ip:" + (request.headers.get("CF-Connecting-IP") || "local"),
  );
  limit(db, ip, 80);
  async function converse() {
    const result = await extract(env, b, reviewed(db));
    result.search =
      result.scope === "uncovered" || result.uncovered.length
        ? candidateSearch(db, [
            ...(result.searchTerms || []),
            ...result.uncovered,
            ...result.needs,
          ])
        : [];
    if (result.question && b.voice === true && env.SARVAM_API_KEY)
      result.audio = await speakFollowup(
        db,
        env,
        result.question,
        b.lang,
      ).catch(() => undefined);
    return result;
  }
  if (path === "guest-assistant") {
    limit(db, "guest-chat:" + ip, 12, 600000);
    limit(db, "quota", 150, 86400000);
    return converse();
  }
  if (path === "guest-speech") {
    limit(db, "guest-mic:" + ip, 24, 600000);
    return transcribe(db, env, { id: ip }, b);
  }
  if (path === "client-error") {
    limit(db, "client-error:" + ip, 6, 60000);
    const report = crashReport({
      kind: "client",
      message: b.message,
      event: b.kind,
      reference: b.reference,
      source: b.source,
      page: b.page,
      url: b.url,
      stack: b.stack,
    });
    ensure(report.message, 400, "Missing error report");
    console.error("client-error", JSON.stringify(report));
    await alertCrash(db, env, "client", report);
    return { ok: true };
  }
  if (path === "verify-scheme") {
    limit(db, "official:" + ip, 12, 600000);
    limit(db, "official-total", 90, 60000);
    return verifyOwner(db, b.url);
  }
  if (path === "coverage")
    return {
      sources: report(db).map(
        ({ url, owner, status, checked, changed, failed }) => ({
          url,
          owner,
          status,
          checked,
          changed,
          ...(changed && owner !== "directory"
            ? {
                topics: changedTopics(
                  db.get("previous:" + url),
                  db.get("excerpt:" + url),
                ),
              }
            : {}),
          failed,
        }),
      ),
      count: db.run("SELECT count(*) n FROM candidates WHERE rules IS NULL")[0]
        .n,
    };
  if (path.startsWith("email/")) return emailRoute(db, env, sec, ip, path, b);
  const auth = request.headers.get("Authorization") || "";
  if (path.startsWith("staff/")) {
    limit(db, "staff" + ip, 10);
    ensure(
      env.ADMIN_TOKEN?.length >= 24 &&
        (await digest(auth)) === (await digest("Bearer " + env.ADMIN_TOKEN)),
      403,
      "Access denied",
    );
    if (path === "staff/compare") {
      ensure(typeof b.url === "string");
      const source = db.run("SELECT * FROM watch WHERE url=?", b.url)[0];
      ensure(source?.changed, 404);
      return {
        before: db.get("previous:" + b.url) || db.get("baseline:" + b.url),
        after: db.get("excerpt:" + b.url) || source.hash,
      };
    }
    if (path === "staff/ack") {
      ensure(typeof b.url === "string" && typeof b.hash === "string");
      ensure(
        db.run(
          "UPDATE watch SET changed=0 WHERE url=? AND hash=? AND failed=0 AND changed>0 RETURNING url",
          b.url,
          b.hash,
        ).length,
        409,
        "Source changed or unavailable. Reload before review.",
      );
      db.set("pending:" + b.url, "");
      db.set("previous:" + b.url, "");
      db.set("baseline:" + b.url, "");
    }
    if (path === "staff/summary") {
      ensure(typeof b.url === "string" && db.get("excerpt:" + b.url), 404);
      return { summary: await summarize(env, db.get("excerpt:" + b.url)) };
    }
    if (path === "staff/discover") await discover(db, true);
    else if (path === "staff/approve") approve(db, b);
    else ensure(["staff/list", "staff/ack"].includes(path), 404);
    return {
      report: report(db),
      rows: db.run(
        "SELECT * FROM candidates WHERE title LIKE ? OR url LIKE ? ORDER BY rules IS NULL DESC,title LIMIT 50 OFFSET ?",
        ...Array(2).fill("%" + String(b.query || "").slice(0, 80) + "%"),
        Number.isSafeInteger(b.offset) && b.offset > 0 ? b.offset : 0,
      ),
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
        "Registration is currently at capacity",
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
    return session(db, env, sec, row);
  }
  ensure(auth.startsWith("Bearer "), 401, "Sign in again");
  const hash = await digest(auth.slice(7));
  const row = db.run(
    "SELECT a.* FROM accounts a JOIN sessions s ON a.id=s.account WHERE token=? AND expires>?",
    hash,
    now,
  )[0];
  ensure(row, 401, "Sign in again");
  if (path === "read") return readPrompt(db, env, row, b);
  if (path === "speech") return transcribe(db, env, row, b);
  if (path === "assistant") {
    limit(db, "ai" + row.id, 12);
    limit(db, "quota", 150, 86400000);
    return converse();
  }
  if (path === "updates") {
    if (!row.vault || row.checked === b.checked) return { changed: false };
    return {
      changed: true,
      profile: await sec.open(row.id, row.vault),
      extras: reviewed(db),
      checked: row.checked,
      due: row.due,
    };
  }
  if (path === "seen") {
    ensure(Number.isSafeInteger(b.seen) && b.seen > 0 && b.seen <= row.checked);
    db.run(
      "INSERT INTO receipts VALUES(?,?) ON CONFLICT(account) DO UPDATE SET seen=max(seen,excluded.seen)",
      row.id,
      b.seen,
    );
    return { ok: true };
  }
  if (path === "save") {
    limit(db, "save:" + row.id, 20);
    const f = b.facts;
    ensure(
      f &&
        !Array.isArray(f) &&
        (valid("age", f.age) || validFocus(f._focus, reviewed(db))) &&
        Object.entries(f).every(([k, v]) =>
          k === "_focus"
            ? validFocus(v, reviewed(db))
            : valid(k, v) || profileValue(k, v),
        ) &&
        (!f.family || !f.children || +f.children < +f.family),
      400,
      "Check age, household size and answers",
    );
    return {
      ...(await scan(db, sec, row, f, Date.now(), b.member)),
      extras: reviewed(db),
    };
  }
  if (path === "rescan") {
    limit(db, "rescan:" + row.id, 6);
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
    if (path === "delete")
      db.run("DELETE FROM receipts WHERE account=?", row.id);
    if (path === "delete") db.run("DELETE FROM accounts WHERE id=?", row.id);
    return { ok: true };
  }
  ensure(false, 404);
}
