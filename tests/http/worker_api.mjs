// Exercise the actual HTTP boundary in local workerd, using disposable credentials.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const root = "http://127.0.0.1:8794/api/";
const health = await fetch(root + "health");
assert.equal(health.status, 200);
assert.deepEqual(await health.json(), {
  status: "ok",
  revision: process.env.GITHUB_SHA,
});
const proof = randomBytes(32).toString("hex");
const account = { alias: "ci_" + proof.slice(0, 14), proof };
async function post(path, body, expected, token = "", headers = {}) {
  const r = await fetch(root + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...headers,
    },
    body: JSON.stringify(body),
  });
  assert.equal(r.status, expected, path + " returned " + r.status);
  assert.equal(r.headers.get("cache-control"), "no-store");
  return r.json();
}
assert.equal((await fetch(root + "save")).status, 405);
await post("login", {}, 403, "", { Origin: "https://example.invalid" });
await post("login", {}, 405, "", { "Content-Type": "text/plain" });
await post("save", { x: "0".repeat(9000) }, 413);
for (const path of [
  "save",
  "logout",
  "delete",
  "rescan",
  "assistant",
  "test-push",
  "push",
])
  await post(path, {}, 401);
for (const path of ["list", "approve", "summary", "discover"])
  await post("staff/" + path, {}, 403);
const { token } = await post("register", account, 200);
await post("register", account, 409);
await post("login", { ...account, proof: "0".repeat(64) }, 401);
await post("staff/list", {}, 403, token);
const staff = process.env.ADMIN_TOKEN;
assert.ok(staff);
await post("staff/list", {}, 200, staff);
await post("staff/summary", { url: "https://example.invalid" }, 404, staff);
await post(
  "staff/approve",
  { url: "https://example.invalid", rules: {} },
  400,
  staff,
);
await post("rescan", {}, 400, token);
await post(
  "assistant",
  { message: "I am 65", lang: 0, field: "age" },
  503,
  token,
);
await post("test-push", {}, 400, token);
await post("push", { subscription: null }, 200, token);
await post(
  "save",
  { facts: { age: "65", family: "1", children: "3" } },
  400,
  token,
);
const facts = {
  everTax: "1",
  informal: "0",
  woman: "0",
  age: "40",
  bank: "1",
  debit: "1",
};
const saved = await post("save", { facts }, 200, token);
assert.equal(saved.due - saved.checked, 72 * 3600000);
assert.equal(saved.inbox.length, 2);
assert.equal((await post("updates", { checked: 0 }, 200, token)).changed, true);
assert.equal(
  (await post("updates", { checked: saved.checked }, 200, token)).changed,
  false,
);
await post("seen", { seen: saved.checked }, 200, token);
assert.deepEqual((await post("rescan", {}, 200, token)).inbox, saved.inbox);
await post("save", { facts, member: "__proto__" }, 400, token);
const family = await post(
  "save",
  { facts: { age: "68" }, member: "parent1" },
  200,
  token,
);
assert.deepEqual(family.facts, facts);
assert.deepEqual(family.members.parent1.facts, { age: "68" });
assert.deepEqual(
  (await post("rescan", {}, 200, token)).members,
  family.members,
);

await post("logout", {}, 200, token);
await post("rescan", {}, 401, token);
const user = await post("login", account, 200);
assert.deepEqual(user.profile.facts, facts);
await post("delete", {}, 200, user.token);
await post("login", account, 401);
console.log("Worker HTTP contracts and account isolation passed");
assert.equal((await post("email/status", {}, 200)).enabled, false);
await post("email/start", { email: "test@example.org" }, 503);
for (const path of ["read", "speech", "seen"]) await post(path, {}, 401);
await post("source-retry", {}, 403);
