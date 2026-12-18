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
import {
  alertCrash,
  alertEdgeCrash,
  allowAlert,
  crashReport,
} from "../services/alerts.js";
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
const facts = {
  everTax: "1",
  informal: "0",
  woman: "0",
  age: "40",
  family: "4",
  bank: "1",
  debit: "1",
  resident: "1",
};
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
        .slice(2, 4)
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
test("email challenges bind address, expire, resist replay and never store recipient or raw code", async (t) => {
  const { env, db, req } = demo();
  const email = "person@example.org";
  await assert.rejects(req("email/start", { email }), { code: 503 });
  Object.assign(env, {
    EMAIL_FROM: "sender@example.com",
    RESEND_API_KEY: "fake",
  });
  const out = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    out.push(JSON.parse(options.body));
    return Response.json({ id: "accepted" });
  });
  await assert.rejects(
    req("email/start", { email: "a@example.org\nBcc:foo@example.net" }),
    { code: 400 },
  );
  const { challenge } = await req("email/start", { email });
  const code = out[0].text.match(/\b\d{8}\b/)[0];
  const row = JSON.stringify(db.run("SELECT * FROM challenges"));
  assert(!row.includes(email) && !row.includes(code));
  await assert.rejects(req("email/start", { email }), { code: 429 });
  await assert.rejects(
    req("email/verify", { email: "other@example.org", code, challenge }),
    { code: 401 },
  );
  const data = await req("email/verify", { email, code, challenge });
  assert(data.token && data.notified);
  assert.match(out[1].html, /Open Alerts/);
  assert.match(out[1].text, /72 hours/);
  assert(!out[1].html.includes(data.token));
  await assert.rejects(req("email/verify", { email, code, challenge }), {
    code: 401,
  });
  assert.equal(db.run("SELECT * FROM challenges").length, 0);
});
test("expired or exhausted codes cannot create an account", async (t) => {
  const { env, db, req } = demo();
  Object.assign(env, {
    EMAIL_FROM: "sender@example.com",
    RESEND_API_KEY: "fake",
  });
  let code;
  t.mock.method(globalThis, "fetch", async (_, o) => {
    code = JSON.parse(o.body).text.match(/\b\d{8}\b/)[0];
    return Response.json({});
  });
  for (const reason of ["expires=0", "attempts=5"]) {
    const email = reason.startsWith("e")
      ? "expired@example.org"
      : "locked@example.org";
    const { challenge } = await req("email/start", { email });
    db.run("UPDATE challenges SET " + reason);
    await assert.rejects(req("email/verify", { challenge, code, email }), {
      code: 401,
    });
  }
  assert.equal(db.run("SELECT * FROM accounts").length, 0);
});
test("Sarvam supports all four languages, authenticated audio only", async (t) => {
  const { env, req } = demo();
  const { token } = await req("register", credentials);
  env.SARVAM_API_KEY = "test";
  const audio = btoa("fake audio sample");
  await assert.rejects(req("speech", {}), { code: 401 });
  await assert.rejects(
    req("speech", { audio, lang: 1, mime: "application/pdf" }, token),
    { code: 400 },
  );
  const locales = [];
  t.mock.method(globalThis, "fetch", async (url, o) => {
    assert.equal(url, "https://api.sarvam.ai/speech-to-text");
    assert.equal(o.body.get("file").type, "audio/webm");
    assert(!o.body.has("facts"));
    locales.push(o.body.get("language_code"));
    return Response.json({
      transcript: "मैं ६५ साल का हूँ",
      language_code: "hi-IN",
    });
  });
  for (let lang = 0; lang < 4; lang++)
    assert.equal(
      (await req("speech", { audio, lang, mime: "audio/webm" }, token))
        .transcript,
      "मैं ६५ साल का हूँ",
    );
  assert.deepEqual(locales, Array(4).fill("unknown"));
  assert.equal(
    (await req("speech", { audio, lang: 0, mime: "audio/webm" }, token)).lang,
    1,
  );
});
test("empty transcript asks to repeat and long transcripts are truncated", async (t) => {
  const { env, req } = demo();
  const { token } = await req("register", credentials);
  env.SARVAM_API_KEY = "test";
  const audio = btoa("fake audio sample");
  const replies = [{ transcript: "   " }, { transcript: "a".repeat(640) }];
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(replies.shift()),
  );
  await assert.rejects(
    req("speech", { audio, lang: 0, mime: "audio/webm" }, token),
    { code: 422 },
  );
  const heard = await req(
    "speech",
    { audio, lang: 0, mime: "audio/webm" },
    token,
  );
  assert.equal(heard.transcript.length, 500);
});
test("completion gate, read receipts and storage pruning follow confirmed answers", async () => {
  const { db, req } = demo();
  const { token } = await req("register", credentials);
  const partial = await req(
    "save",
    { facts: { age: "40", bank: "1", debit: "1" } },
    token,
  );
  assert(!partial.complete);
  assert.deepEqual(partial.matches, []);
  const saved = await req("save", { facts }, token);
  assert.equal(saved.inbox.length, 2);
  await req("seen", { seen: saved.checked }, token);
  const changed = await req("save", { facts: { ...facts, debit: "0" } }, token);
  assert.deepEqual(changed.matches, []);
  assert.deepEqual(changed.inbox, []);
  const again = await req("login", credentials);
  assert.equal(again.seen, saved.checked);
  assert.deepEqual(again.profile.inbox, []);
  await req("delete", {}, again.token);
  assert.deepEqual(db.run("SELECT * FROM receipts"), []);
});
test("speech output only uses public localized prompts", async (t) => {
  const { req, env } = demo();
  env.SARVAM_API_KEY = "test";
  const { token } = await req("register", credentials);
  await assert.rejects(req("read", { field: "freeform", lang: 1 }, token), {
    code: 400,
  });
  t.mock.method(globalThis, "fetch", async (_, o) => {
    assert.equal(JSON.parse(o.body).language_code, "hi-IN");
    assert(!o.body.includes("not-for-tts"));
    return Response.json({ audios: ["UklGRg=="] });
  });
  assert.equal(
    (
      await req(
        "read",
        { field: "situation", lang: 1, text: "not-for-tts" },
        token,
      )
    ).audio,
    "UklGRg==",
  );
});

import { audioResponse } from "../services/speech.js";
import {
  candidate,
  fingerprintPDF,
  record,
  report,
  safeURL,
} from "../services/sources.js";
import { questions } from "../../src/services/catalog.ts";
import { questionText } from "../../src/services/prompts.ts";
test("every localized prompt plays without a local voice, caches and supports byte ranges", async (t) => {
  // Simulate users reading the catalogue over time, preserving the 48/minute limit.
  let clock = Date.now();
  t.mock.method(Date, "now", () => clock);
  const { db, env } = demo();
  env.SARVAM_API_KEY = "fake";
  let hits = 0;
  t.mock.method(globalThis, "fetch", async (_, opts) => {
    hits++;
    const b = JSON.parse(opts.body);
    assert(b.text && b.language_code);
    return Response.json({ audios: [btoa("RIFFwavdata")] });
  });
  for (const lang of [0, 1, 2, 3]) {
    for (const field of [
      "situation",
      "complete",
      "documents",
      "skipped",
      "review",
      "excluded",
      "possible",
      ...Object.keys(questions),
    ]) {
      const url =
        "https://test.invalid/api/audio?field=" + field + "&lang=" + lang;
      if (lang)
        assert.notEqual(questionText(field, lang), questionText(field, 0));
      clock += 2000;
      const old = hits;
      assert.equal(
        (await audioResponse(db, env, new Request(url))).status,
        200,
      );
      const part = await audioResponse(
        db,
        env,
        new Request(url, { headers: { Range: "bytes=0-1" } }),
      );
      assert.equal(part.status, 206);
      assert.equal(await part.text(), "RI");
      assert.equal(hits, old + 1);
    }
  }
  await assert.rejects(
    audioResponse(
      db,
      env,
      new Request("https://test.invalid/api/audio?field=private&lang=2"),
    ),
    { code: 400 },
  );
});
test("same-URL PDF revision queues review, preserves last success after failure, alerts once", async () => {
  const { db, req } = demo(),
    url = "https://www.pmuy.gov.in/example.pdf",
    owner = screen(facts)[2].url;
  const { token } = await req("register", credentials);
  const saved = await req("save", { facts }, token);
  db.run("INSERT INTO watch(url,owner) VALUES(?,?)", url, owner);
  const current = () => db.run("SELECT * FROM watch")[0];
  const pdf = async (v) => ({
    kind: "PDF",
    hash: await fingerprintPDF(
      new TextEncoder().encode("%PDF-" + v.repeat(200)).buffer,
    ),
  });
  record(db, current(), await pdf("a"), 10);
  record(db, current(), await pdf("b"), 20);
  record(db, current(), null, 30);
  assert.equal(report(db)[0].status, "Review change");
  assert.equal(current().checked, 20);
  assert.equal(current().failed, 1);
  const changed = await req("rescan", {}, token);
  assert.notDeepEqual(changed.matches, saved.matches);
  assert.deepEqual((await req("rescan", {}, token)).inbox, changed.inbox);
  await assert.rejects(
    fingerprintPDF(new TextEncoder().encode("<html>").buffer),
  );
});
test("restrict discovery to official sources and hold unreviewed listings", () => {
  const { db } = demo();
  assert.equal(
    safeURL("https://financialservices.gov.in.example.org"),
    undefined,
  );
  assert(!candidate(db, "https://www.myscheme.gov.in/other", "wrong"));
  assert(candidate(db, "https://www.myscheme.gov.in/schemes/abc", "Scheme"));
  assert.equal(db.run("SELECT * FROM candidates")[0].rules, null);
});
test("additional pension and basic account checks enforce independent income criteria", () => {
  const p = {
    ...facts,
    everTax: "0",
    citizen: "1",
    informal: "1",
    insured: "0",
    tax: "0",
    earnings: "15000",
  };
  assert.deepEqual(
    screen(p)
      .slice(4, 7)
      .map((x) => x.status),
    ["possible", "excluded", "possible"],
  );
  assert.equal(screen({ ...p, earnings: "15001" })[6].status, "excluded");
  assert.equal(screen({ ...p, age: "41" })[4].status, "excluded");
  assert.equal(screen({ ...p, bank: "0" })[5].status, "possible");
});

test("outbound credentialed requests use Worker-compatible manual redirects", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const service of ["assistant", "mail", "speech", "scan", "sources"]) {
    const source = await readFile(
      new URL("../services/" + service + ".js", import.meta.url),
      "utf8",
    );
    assert(!source.includes('redirect: "error"'));
    assert.equal(
      source.match(/await fetch\(/g)?.length,
      source.match(/redirect: "manual"/g)?.length,
      service,
    );
  }
});

import { recoverSource } from "../services/sources.js";
import { digest } from "../services/security.js";
test("recovery accepts only authenticated failed sources and runs the same PDF checks", async () => {
  const { db, env } = demo(),
    url = "https://www.pmuy.gov.in/notice.pdf";
  const token = await digest("source-recovery-v1:" + env.ADMIN_TOKEN);
  function request(auth, body) {
    return new Request("https://test.invalid/api/source-retry", {
      method: "POST",
      headers: {
        "X-Source": url,
        "X-Final": url,
        "Content-Length": String(body.length),
        authorization: "Bearer " + auth,
      },
      body,
    });
  }
  const pdf = "%PDF-" + "A".repeat(200);
  await assert.rejects(recoverSource(db, env, request("wrong", pdf)), {
    code: 403,
  });
  await assert.rejects(recoverSource(db, env, request(token, pdf)), {
    code: 409,
  });
  db.run("INSERT INTO watch(url,owner,failed) VALUES(?,?,1)", url, url);
  await assert.rejects(recoverSource(db, env, request(token, "bad")), {
    code: 422,
  });
  await recoverSource(db, env, request(token, pdf));
  assert.equal(report(db)[0].status, "Checked");
});

import {
  validFocus,
  assessment as targetedAssessment,
} from "../../src/services/catalog.ts";
test("free-form needs carry context and select only reviewed scheme rules", async (t) => {
  const env = { GEMINI_API_KEY: "fixture" };
  let result = {
    scope: "clarify",
    needs: ["Missed delivery", "No local banking"],
    facts: { lpg: "0" },
    question: "What stopped the delivery?",
  };
  t.mock.method(globalThis, "fetch", async (_, options) => {
    const input = JSON.parse(
      JSON.parse(options.body).contents[0].parts[0].text,
    );
    assert.ok(!input.currentNeeds.includes("1234567890"));
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: { parts: [{ text: JSON.stringify(result) }] },
        },
      ],
    });
  });
  const input = {
    message: "mere ghar mein gas nahi aa rahi hai",
    lang: 0,
    field: "situation",
    context: ["1234567890"],
  };
  const first = await extract(env, input);
  assert.deepEqual(first.facts, {});
  assert.equal(first.needs.length, 2);
  result = {
    scope: "focused",
    targets: [5, 3000],
    facts: { bank: "0" },
    needs: ["Open first account"],
    uncovered: ["Delivery issue"],
  };
  const next = await extract(env, {
    ...input,
    message: "No account either",
    context: first.needs,
  });
  assert.equal(next.targets.length, 1);
  const _focus = next.targets[0];
  assert.ok(validFocus(_focus));
  assert.ok(!validFocus("https://example.com"));
  assert.deepEqual(targetedAssessment({ _focus }).needed, ["bank"]);
  assert.equal(targetedAssessment({ _focus, bank: "0" }).matches.length, 1);
  assert.equal(targetedAssessment({ _focus, bank: "1" }).matches.length, 0);
});

test("a missing service is not proof of having no account or connection", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [
              {
                text: JSON.stringify({
                  scope: "focused",
                  facts: { bank: "0", lpg: "0" },
                  targets: [5],
                }),
              },
            ],
          },
        },
      ],
    }),
  );
  for (const message of [
    "my wages stopped coming",
    "pension nahi aa rahi hai",
    "बिजली नहीं आ रही है",
    "I am not receiving my scholarship",
  ]) {
    const x = await extract(
      { GEMINI_API_KEY: "fixture" },
      { message, lang: 1, field: "situation" },
    );
    assert.equal(x.scope, "clarify");
    assert.ok(x.question);
    assert.deepEqual(x.facts, {});
  }
});

test("client crash reports are validated, clipped, emailed and rate limited", async (t) => {
  const empty = demo();
  await assert.rejects(empty.req("client-error", { message: " \u0007 " }), {
    code: 400,
  });
  const { req, env } = demo();
  Object.assign(env, {
    RESEND_API_KEY: "re_test_key",
    EMAIL_FROM: "alerts@example.com",
    NOTIFY_EMAIL: "owner@example.com",
    RELEASE_SHA: "abc1234",
  });
  const sent = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return Response.json({ id: "email-1" });
  });
  assert.deepEqual(
    await req("client-error", {
      message: "boom ".repeat(300),
      page: "/#alerts",
      url: "https://haqengine.example/",
      stack: "s".repeat(5000),
    }),
    { ok: true },
  );
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, "https://api.resend.com/emails");
  assert.deepEqual(sent[0].body.to, ["owner@example.com"]);
  assert.match(sent[0].body.subject, /^HaqEngine crash alert: client failure/);
  assert.ok(!JSON.stringify(sent).includes("boom"));
  assert.ok(!JSON.stringify(sent).includes("haqengine.example"));
  assert.match(sent[0].body.text, /Kind: client/);
  assert.match(sent[0].body.text, /Revision: abc1234/);
  assert.match(sent[0].body.text, /Origin: Visitor browser/);
  assert.ok(sent[0].body.text.includes("Page: /#alerts"));
  assert.ok(sent[0].body.text.length <= 4000);
  assert.ok(!sent[0].body.text.includes("s".repeat(1201)));
  const results = [];
  for (let i = 0; i < 7; i++) {
    try {
      await req("client-error", { message: "extra " + i });
      results.push(200);
    } catch (error) {
      results.push(error.code);
    }
  }
  assert.deepEqual(results, [200, 200, 200, 200, 200, 429, 429]);
  assert.equal(sent.length, 6);
});

test("crash alert throttling and recipient fallback", async (t) => {
  const { db, env } = demo();
  Object.assign(env, {
    RESEND_API_KEY: "re_test_key",
    EMAIL_FROM: "alerts@example.com",
    RELEASE_SHA: "rev",
  });
  const start = 1_700_000_000_000;
  assert.equal(allowAlert(db, "alert:test", 2, 60000, start), true);
  assert.equal(allowAlert(db, "alert:test", 2, 60000, start + 1), true);
  assert.equal(allowAlert(db, "alert:test", 2, 60000, start + 2), false);
  assert.equal(allowAlert(db, "alert:test", 2, 60000, start + 61000), true);
  const sent = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    sent.push(JSON.parse(init.body));
    return Response.json({ id: "x" });
  });
  const report = crashReport({
    kind: "error",
    message: "server blew up",
    stack: "at line",
  });
  assert.equal(await alertCrash(db, env, "worker", report), true);
  assert.deepEqual(sent[0].to, ["alerts@example.com"]);
  assert.match(sent[0].text, /Origin: Worker runtime/);
  assert.equal(await alertEdgeCrash(env, report, 2_000_000_000_000), true);
  assert.equal(await alertEdgeCrash(env, report, 2_000_000_000_001), false);
  assert.equal(await alertEdgeCrash(env, report, 2_000_000_061_000), true);
  assert.equal(sent.length, 3);
});

import { verifyOwner, candidateSearch } from "../services/sources.js";
test("profile discovery separates unknown, excluded and matched rules, including independent geography", () => {
  const profile = {
    _discovery: "1",
    _work: "Student",
    _category: "ST",
    _home: "Hisar",
    _state: "Maharashtra",
    age: "65",
    postMatric: "1",
  };
  const partial = targetedAssessment(profile);
  assert.equal(partial.matches.length, 0);
  assert(partial.suggestions.some((r) => r.i === 9));
  assert(!partial.suggestions.some((r) => [1, 8].includes(r.i)));
  assert(
    targetedAssessment({ ...profile, houseIncome: "250000" }).matches.some(
      (r) => r.i === 9,
    ),
  );
  assert(
    !targetedAssessment({ ...profile, houseIncome: "250001" }).matches.some(
      (r) => r.i === 9,
    ),
  );
  assert(
    !targetedAssessment({
      ...profile,
      _category: "SC",
      houseIncome: "10000",
    }).matches.some((r) => r.i === 8),
  );
  assert(
    targetedAssessment({
      ...profile,
      _category: "SC",
      guardianIncome: "200000",
    }).matches.some((r) => r.i === 8),
  );
  assert.equal(screen({ grid: "0", solar: "1" })[7].status, "excluded");
  assert.equal(screen({ grid: "1", solar: "1" })[7].status, "possible");
  assert.equal(screen({ grid: "1" })[7].status, "missing");
});
test("encrypted saved profile rechecks the catalogue beyond last focus and rejects invalid locations", async () => {
  const { db, req } = demo(),
    { token } = await req("register", credentials);
  const f = {
    ...facts,
    _focus: screen({})[2].url,
    _discovery: "1",
    _state: "Maharashtra",
    _district: "Mumbai",
    _home: "Pune",
    _work: "Salaried",
    _religion: "Optional",
    _ethnicity: "Optional",
  };
  const saved = await req("save", { facts: f }, token);
  assert.equal(saved.matches.length, 2);
  assert.equal(saved.due - saved.checked, 72 * 3600000);
  assert(!db.run("SELECT vault FROM accounts")[0].vault.includes("Mumbai"));
  assert.deepEqual((await req("rescan", {}, token)).facts, f);
  await assert.rejects(
    req("save", { facts: { ...f, _district: "1234567890" } }, token),
    { code: 400 },
  );
});
test("source verification uses known owners and flags pending amendments even on a recent fetch", async () => {
  const { db } = demo(),
    url = screen({})[5].url;
  await assert.rejects(verifyOwner(db, "https://example.org"), { code: 400 });
  db.run(
    "INSERT INTO watch(url,owner,checked,changed) VALUES(?,?,?,1)",
    url,
    url,
    Date.now(),
  );
  db.run(
    "INSERT INTO watch(url,owner,checked) VALUES(?,?,?)",
    "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2303702&lang=2&reg=48",
    url,
    Date.now(),
  );
  assert.equal((await verifyOwner(db, url)).clear, false);
  db.run("UPDATE watch SET changed=0 WHERE owner=?", url);
  assert.equal((await verifyOwner(db, url)).clear, true);
});
test("directory ranks overlap beyond the first 400 rows", () => {
  const { db } = demo();
  for (let i = 0; i < 420; i++)
    db.run(
      "INSERT INTO candidates(url,title) VALUES(?,?)",
      "https://www.myscheme.gov.in/schemes/a" + i,
      "generic",
    );
  db.run(
    "INSERT INTO candidates(url,title) VALUES(?,?)",
    "https://www.myscheme.gov.in/schemes/z",
    "Rural housing",
  );
  assert.equal(
    candidateSearch(db, ["Rural housing"])[0]?.title,
    "Rural housing",
  );
});
test("MahaDBT discovery confines query parameters to scheme identifiers", () => {
  const { db } = demo(),
    url =
      "https://mahadbt.maharashtra.gov.in/SchemeData/SchemeData?str=" +
      "B".repeat(64);
  assert(candidate(db, url, "SBC scholarship"));
  assert(!candidate(db, url + "&redirect=anything", "bad"));
  assert.equal(candidateSearch(db, ["SBC"])[0].url, url);
  assert.equal(reviewedForTest(db).length, 0);
});
import { reviewed as reviewedForTest } from "../services/scan.js";
