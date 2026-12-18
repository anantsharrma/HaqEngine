import test from "node:test";
import assert from "node:assert/strict";
import { assess, sample } from "../src/rules.ts";
import { parse } from "../src/voice.ts";
for (const [key, pass, fail] of [
  ["age", 18, 17],
  ["monthly", 10000, 10001],
  ["kcc", 50000, 50001],
  ["land", 2.5, 2.51],
  ["season", 4.99, 5],
  ["total", 7.49, 7.5],
  ["house", 30, 30.1],
]) {
  test(key, () => {
    for (const [v, expected] of [
      [pass, "possible"],
      [fail, "excluded"],
      ["", "missing"],
      [-1, "missing"],
    ])
      assert.equal(
        assess({ ...sample(0), [key]: String(v) }, 0).status,
        expected,
      );
  });
}
test("Haryana timeline and exception", () => {
  const f = sample(1);
  assert.equal(assess(f, 1, 0).status, "excluded");
  assert.equal(assess(f, 1, 1).status, "review");
  assert.equal(assess(f, 1, 2).amount, 1200);
  assert.equal(assess({ ...f, retiree: "" }, 1).status, "missing");
  assert.equal(assess({ ...f, annual: "300001" }, 1).amount, 0);
});
test("local candidate values", () => {
  assert.equal(parse("मेरी उम्र बासठ साल है").age, "62");
  assert.equal(parse("KCC 75 thousand").kcc, "75000");
  assert.equal(parse("ઉંમર ૬૫").age, "65");
});
import { answer } from "../src/voice.ts";
test("voice confirmation values", () => {
  assert.equal(answer("હા", true), "1");
  assert.equal(answer("नाही", true), "0");
  assert.equal(answer("₹ not sure", false), undefined);
  assert.equal(answer("पचास हजार", false), "50000");
});

import { listen } from "../src/voice.ts";
test("voice requires local recognition and fails closed", () => {
  let started = false, failed = false;
  globalThis.window = {SpeechRecognition: class { start(){started=true;} }};
  try {
    listen("hi-IN",()=>{},()=>{failed=true;});
    assert.ok(failed && !started);
    window.SpeechRecognition = class {
      processLocally = false;
      start(){started=this.processLocally && this.lang==="hi-IN";}
    };
    listen("hi-IN",()=>{},()=>{});
    assert.ok(started);
  } finally { delete globalThis.window; }
});

import { offlineExtract, offlineHelp, offlineSpeech } from "../worker/services/fallback.js";
test("provider fallbacks stay deterministic when external APIs fail", () => {
  const out = offlineExtract(null, { message: "I am 62 years old and a woman", field: "situation", lang: 0 });
  assert.equal(out.offline, true);
  assert.equal(out.facts.age, "62");
  assert.equal(out.facts.woman, "1");
  assert.ok(out.question && out.questionText === out.question);
  const numeric = offlineExtract(null, { message: "75000", field: "kcc", lang: 1 });
  assert.equal(numeric.facts.kcc, "75000");
  const help = offlineHelp({}, { message: "help", lang: 1 });
  assert.equal(help.offline, true);
  assert.ok(help.say.length > 10);
  const speech = offlineSpeech(1);
  assert.deepEqual({ transcript: speech.transcript, lang: speech.lang, fallback: speech.fallback }, { transcript: "", lang: "hi-IN", fallback: "browser" });
});
