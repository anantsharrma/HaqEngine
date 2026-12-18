import test from "node:test";
import assert from "node:assert/strict";
import { requirements, checkEvidence } from "../src/services/evidence.ts";
test("each built-in scheme has evidence checks; mismatched documents stay unconfirmed", () => {
  assert.equal(requirements.length, 13);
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
test("income reconciliation only compares explicit annual amounts", async () => {
  const { incomeConflict } = await import("../src/services/evidence.ts");
  assert(incomeConflict("Annual family income: ₹2,50,001", "250000"));
  assert(!incomeConflict("Annual income: 2.5 lakh", "250000"));
  assert(!incomeConflict("वार्षिक आय: २,५०,०००", "250000"));
  assert(!incomeConflict("Monthly income: 12000", "250000"));
});
test("Jaipur has separate evidence checks for the ID and Schedule III", () => {
  assert(
    checkEvidence(
      "studentCard",
      "Student Identity Card, Roll No. 12345, Jaipur College",
    ),
  );
  assert(
    checkEvidence(
      "scheduleIII",
      "SCHEDULE-III Name of Student Seal of the Institution",
    ),
  );
  assert(
    !checkEvidence(
      "studentCard",
      "Schedule III Name of student and institution",
    ),
  );
  assert(!checkEvidence("scheduleIII", "College student identity card"));
});
