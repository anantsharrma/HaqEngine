import test from "node:test";
import assert from "node:assert/strict";
import { answer } from "../src/voice.ts";
import { profileFields, profileValue } from "../src/services/profile.ts";
import { translate } from "../src/rules.ts";
import { optionLabel, digits } from "../src/services/vernacular.ts";
test("Every profile option has a local label without changing saved values", () => {
  for (const [k, [, values]] of Object.entries(profileFields)) {
    for (const value of values || []) {
      assert.equal(optionLabel(value, translate(0)), value);
      assert.ok(profileValue(k, value));
      for (const i of [1, 2, 3])
        assert.match(
          optionLabel(value, translate(i)),
          i === 3 ? /[અ-હ]/ : /[अ-ह]/,
        );
    }
  }
});
test("Common short replies stay distinct from qualified answers", () => {
  for (const v of ["जी हाँ।", "ji haan", "હા જી", "होय"])
    assert.equal(answer(v, true), "1");
  for (const v of ["जी नहीं", "नाही हो", "ના જી", "nhi"])
    assert.equal(answer(v, true), "0");
  for (const v of ["हाँ लेकिन अब नहीं", "haan par nahi", "saath"])
    assert.equal(answer(v, false), undefined);
  assert.equal(answer("हाँ लेकिन अब नहीं", true), undefined);
});
test("Local digits and spoken amounts", () => {
  assert.equal(digits("१२३૪૫૬૭૮૯૦"), "1234567890");
  for (const v of ["नौ हज़ार", "નવ હજાર", "नऊ हजार", "nau hazaar", "૯,૦૦૦"])
    assert.equal(answer(v, false), "9000", v);
  assert.equal(answer("दो लाख", false), "200000");
});
