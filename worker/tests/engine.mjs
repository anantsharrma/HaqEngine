import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { database } from "../db.js";
import { route } from "../routes/accounts.js";
import { security, random, b64 } from "../services/security.js";
import {
  tick,
  approve,
  subscription,
  vapid,
  notify,
} from "../services/scan.js";
import { extract } from "../services/assistant.js";
import { cycle } from "../config.js";
import { screen } from "../../src/services/catalog.ts";
function demo() {
  const sql = new DatabaseSync(":memory:");
  const db = database({ exec: (q, ...args) => sql.prepare(q).all(...args) });
  const env = {
    PROFILE_KEY: random(),
    ADMIN_TOKEN: random(),
    VAPID_CONTACT: "mailto:test@example.com",
  };
  const req = (path, b = {}, token = "") =>
    route(
      db,
      env,
      new Request("https://test.invalid", {
        headers: { Authorization: "Bearer " + token },
      }),
      path,
      b,
    );
  db.set("last", Date.now());
  return { db, req, env };
}
const credentials = { alias: "demos", proof: "a".repeat(64) };
const facts = { age: "40", family: "4", bank: "1", debit: "1", resident: "1" };
test("profiles encrypted, authentication, separation and deletion", async () => {
  const { db, req } = demo();
  const { token } = await req("register", credentials);
  await assert.rejects(
    req("login", { ...credentials, proof: "b".repeat(64) }),
    { code: 401 },
  );
  await assert.rejects(
    req("save", { facts: { ...facts, name: "PII" } }, token),
    { code: 400 },
  );
  await assert.rejects(req("save", { facts }), { code: 401 });
  const profile = await req("save", { facts }, token);
  assert.equal(profile.inbox.length, 2);
  assert.equal(profile.due - profile.checked, cycle);
  assert.ok(
    !JSON.stringify(db.run("SELECT * FROM accounts")).includes("family"),
  );
  const other = await req("register", { ...credentials, alias: "other" });
  assert.equal(other.profile, null);
  await req("logout", {}, token);
  await assert.rejects(req("rescan", {}, token), { code: 401 });
  const again = await req("login", credentials);
  assert.deepEqual(again.profile.facts, facts);
  await req("delete", {}, again.token);
  await assert.rejects(req("login", credentials), { code: 401 });
});
test("cron skips profiles before due, detects approved listings and avoids duplicate alerts", async () => {
  const { db, req, env } = demo();
  const { token } = await req("register", credentials);
  const profile = await req("save", { facts }, token);
  await tick(db, env);
  assert.equal(
    db.run("SELECT checked FROM accounts")[0].checked,
    profile.checked,
  );
  const url = "https://socialjusticehry.gov.in/example/";
  db.run("INSERT INTO candidates(url,title) VALUES(?,?)", url, "Example");
  await assert.rejects(
    req("staff/approve", { url, rules: { resident: [1, 1] } }, token),
    { code: 403 },
  );
  approve(db, { url, rules: { resident: [1, 1], age: [30, 60] } });
  await tick(db, env);
  const a = await req("rescan", {}, token);
  assert.equal(a.inbox.length, 3);
  assert.equal(a.inbox[0].url, url);
  assert.equal((await req("rescan", {}, token)).inbox.length, 3);
});
test("insurance age boundaries and incomplete answers", () => {
  for (const [age, a, b] of [
    [17, false, false],
    [18, true, true],
    [50, true, true],
    [51, true, false],
    [70, true, false],
    [71, false, false],
  ])
    assert.deepEqual(
      screen({ ...facts, age: String(age) })
        .slice(2)
        .map((x) => x.status === "possible"),
      [a, b],
    );
  assert.equal(screen({ age: "40" })[2].status, "missing");
});
test("Gemini payload excludes other profile fields, model output is allowlisted", async (t) => {
  const env = { GEMINI_API_KEY: "fake" };
  const b = {
    message: "I am 40",
    lang: 0,
    field: "age",
    private: "not-for-model",
  };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.ok(!options.body.includes(b.private));
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [
              {
                text: JSON.stringify({
                  facts: { age: "40", name: "N", tax: "7", bank: "1" },
                }),
              },
            ],
          },
        },
      ],
    });
  });
  assert.deepEqual((await extract(env, b)).facts, { age: "40", bank: "1" });
  await assert.rejects(extract(env, { ...b, message: "123456789012" }), {
    code: 400,
  });
  await assert.rejects(extract({}, b), { code: 503 });
});
test("encrypted Web Push payload with mock gateway, rejects unapproved destinations", async (t) => {
  const { db, env, req } = demo();
  const { token } = await req("register", credentials);
  const keys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const sub = {
    endpoint: "https://fcm.googleapis.com/fcm/send/sample",
    keys: {
      p256dh: b64(await crypto.subtle.exportKey("raw", keys.publicKey)),
      auth: b64(crypto.getRandomValues(new Uint8Array(16))),
    },
  };
  assert.throws(() =>
    subscription({ ...sub, endpoint: "https://example.org/push" }),
  );
  await req("push", { subscription: sub }, token);
  await req("save", { facts }, token);
  const row = db.run("SELECT * FROM accounts")[0];
  assert.equal(row.pending, 1);
  assert.ok(!row.subscription.includes("fcm"));
  t.mock.method(globalThis, "fetch", async (url, o) => {
    assert.equal(url, sub.endpoint);
    assert.ok(o.body.byteLength > 20);
    return new Response("", { status: 201 });
  });
  await notify(db, security(env), env, row);
  assert.equal(db.run("SELECT pending FROM accounts")[0].pending, 0);
});
test("rescan detects a revision after 72 hours with app closed", async () => {
  const { db, env, req } = demo();
  const { token } = await req("register", credentials);
  const saved = await req("save", { facts }, token);
  db.run(
    "INSERT INTO candidates VALUES(?,?,?,?)",
    "https://socialjusticehry.gov.in/update/",
    "Reviewed listing",
    JSON.stringify({ resident: [1, 1] }),
    1,
  );
  db.run("UPDATE accounts SET due=?", Date.now() - 1);
  await tick(db, env);
  const again = await req("login", credentials);
  assert.equal(again.profile.inbox.length, saved.inbox.length + 1);
  assert.equal(again.due - again.checked, cycle);
});
test("public summaries require staff approval to access and never use client text", async (t) => {
  const { req, db, env } = demo();
  const url = "https://www.pmuy.gov.in/ujjwala2.html";
  db.set("excerpt:" + url, "Public notice");
  env.GEMINI_API_KEY = "fake";
  await assert.rejects(req("staff/summary", { url }), { code: 403 });
  t.mock.method(globalThis, "fetch", async (u, opts) => {
    assert.ok(
      opts.body.includes("Public notice") &&
        !opts.body.includes("SECRET INPUT"),
    );
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: { parts: [{ text: "Public draft" }] },
        },
      ],
    });
  });
  assert.equal(
    (
      await req(
        "staff/summary",
        { url, message: "SECRET INPUT" },
        env.ADMIN_TOKEN,
      )
    ).summary,
    "Public draft",
  );
});
