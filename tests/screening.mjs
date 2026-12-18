import test from "node:test";
import assert from "node:assert/strict";
import { screen, monitoring } from "../src/services/catalog.ts";
import { expiry } from "../src/services/evidence.ts";
import { changedTopics } from "../worker/services/changes.js";
test("MH screening benchmark: 504 age, income and exclusion cases", () => {
  const _focus = screen({})[11].url;
  for (let age = 0; age <= 83; age++)
    for (const income of [249999, 250000, 250001])
      for (const clear of ["1", "0"]) {
        const facts = {
          _focus,
          _discovery: "1",
          woman: "1",
          age: String(age),
          mhResident: "1",
          houseIncome: String(income),
          ladkiGroup: "1",
          linkedBank: "1",
          ladkiClear: clear,
          tax: "0",
        };
        const expected =
          age >= 21 && age <= 65 && income <= 250000 && clear === "1";
        assert.equal(
          monitoring(facts).matches.some((x) => x.url === _focus),
          expected,
        );
      }
});
test("farmer status alone cannot prove ownership or exclusions", () => {
  const f = { _work: "Farmer", _discovery: "1", tax: "0" };
  const hit = (x) => monitoring({ ...f, ...x }).matches.some((r) => r.i === 10);
  assert(!hit({}));
  assert(!hit({ farmland: "1" }));
  assert(hit({ farmland: "1", kisanClear: "1" }));
  assert(!hit({ farmland: "1", kisanClear: "1", tax: "1" }));
});
test("expiry is inclusive and ignores birth dates", () => {
  const now = new Date(2026, 11, 18);
  assert.equal(expiry("DOB 01/02/2000", now), undefined);
  assert.equal(expiry("Valid till 18/12/2026", now), "current");
  assert.equal(expiry("Expiry date: 2026-12-17", now), "expired");
  assert.equal(expiry("Expiry 31/02/2025", now), "unclear");
});
test("source topic hints omit unrelated and unchanged clauses", () => {
  assert.deepEqual(
    changedTopics("Age 21. Income 100. A", "Age 21. Income 110. B"),
    ["income"],
  );
  assert.deepEqual(changedTopics("", "Age 21"), []);
});
