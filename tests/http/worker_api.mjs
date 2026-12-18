// Exercise the actual HTTP boundary in local workerd, using disposable credentials.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const root = "http://127.0.0.1:8794/api/";
const health = await fetch(root + "health");
assert.equal(health.status, 200);
assert.equal(health.headers.get("x-haqengine-backend"), "FastAPI");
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
const busURL="https://transport.rajasthan.gov.in/content/transportportal/en/jaipur-bus/offce-orders/traffic-orders.html";
const busFacts={_focus:busURL,_discovery:"1",busRegular:"1",busRoute:"1",busService:"1",busDay:"1",busDistance:"75"};
const sources=(await post("coverage",{},200)).sources.filter(r=>r.owner===busURL);
assert.ok(sources.some(r=>r.url.includes("D-6163")) && sources.some(r=>r.url===busURL));
const busSave=await post("save",{facts:busFacts},200,token);
assert.equal(busSave.inbox[0].url,busURL);
assert.deepEqual((await post("rescan",{},200,token)).matches,busSave.matches);
assert.deepEqual((await post("save",{facts:{...busFacts,busDistance:"76"}},200,token)).matches,[]);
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
// Legacy family slots are gone: screening runs for Myself or a connected account only.
await post("save", { facts, member: "parent1" }, 400, token);

await post("logout", {}, 200, token);
await post("rescan", {}, 401, token);
const user = await post("login", account, 200);
assert.deepEqual(user.profile.facts, facts);
const resumed = await post("resume", {}, 200, user.token);
assert.deepEqual(resumed.profile.facts, facts);
assert.ok(resumed.token);

const partnerProof = randomBytes(32).toString("hex");
const partnerAlias = "fam_" + partnerProof.slice(0, 12);
const partner = { alias: partnerAlias, proof: partnerProof };
const { token: partnerToken } = await post("register", partner, 200);
const invited = await post(
  "family/invite",
  { email: partnerAlias, label: "Main user" },
  200,
  user.token,
);
assert.equal(invited.status, "pending");
assert.equal("connected" in invited, false, "invites must not disclose account existence");
const pending = (await post("resume", {}, 200, partnerToken)).family.pending;
assert.equal(pending.length, 1);
assert.equal(pending[0].label, "Main user");
await post("family/accept", { id: pending[0].id, label: partnerAlias }, 200, partnerToken);
const connected = (await post("resume", {}, 200, user.token)).family.connected;
assert.equal(connected.length, 1);
assert.equal(connected[0].label, partnerAlias);
const onBehalf = await post(
  "save",
  { facts: { age: "66" }, member: "link:" + connected[0].id },
  200,
  user.token,
);
assert.deepEqual(onBehalf.members["link:" + connected[0].id].facts, {
  age: "66",
});
const partnerView = (await post("resume", {}, 200, partnerToken)).profile;
assert.ok(
  Object.keys(partnerView.members || {}).some((k) => k.startsWith("link:")),
);
await post("family/remove", { id: connected[0].id }, 200, user.token);
for (const credential of [user.token, partnerToken]) {
  const view = await post("resume", {}, 200, credential);
  assert.deepEqual(view.profile.members ?? {}, {});
  assert.deepEqual(view.family.connected, []);
}
await post(
  "save",
  { facts: { age: "66" }, member: "link:" + connected[0].id },
  403,
  user.token,
);
await post("delete", {}, 200, partnerToken);
await post("delete", {}, 200, user.token);
await post("login", account, 401);
assert.ok((await post("coverage", {}, 200)).sources.length >= 25);
console.log("Worker HTTP contracts and account isolation passed");
assert.equal((await post("email/status", {}, 200)).enabled, false);
await post("email/start", { email: "test@example.org" }, 503);
for (const path of ["read", "speech", "help", "seen"]) await post(path, {}, 401);
await post(
  "guest-help",
  { message: "What does this page show?", lang: 0, screen: "schemes" },
  503,
);
await post("source-retry", {}, 403);
