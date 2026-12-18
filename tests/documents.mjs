import test from "node:test";
import assert from "node:assert/strict";
import { requirements, checkEvidence } from "../src/services/evidence.ts";
test("each built-in scheme has evidence checks; mismatched documents stay unconfirmed", () => {
  assert.equal(requirements.length, 12);
  for (const fields of requirements)
    for (const key of fields)
      assert(!checkEvidence(key, "An unrelated document with text"));
  assert(checkEvidence("bank", "Bank statement account number redacted"));
  assert(!checkEvidence("identity", "Bank statement account number redacted"));
  assert(checkEvidence("accident", "PMSBY enrolment and consent form"));
  assert(!checkEvidence("life", "PMSBY enrolment and consent form"));
});
test("separate pages cannot manufacture a bank record", async () => {
  assert(
    !checkEvidence(
      "bank",
      "bank material and other unrelated text\faccount reference",
    ),
  );
  assert(
    checkEvidence("bank", "cover page\fbank statement with account reference"),
  );
  const { expiry } = await import("../src/services/evidence.ts");
  assert.equal(
    expiry("Valid till 01/01/2030\fExpiry 12/01/2020", new Date(2026, 0, 1)),
    "expired",
  );
});
