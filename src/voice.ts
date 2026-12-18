import { digits } from "./services/vernacular.ts";
import type { Facts } from "./rules";
function normalize(raw: string) {
  let s = digits(raw)
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, "$1")
    .trim();
  // Convert number words only when the unit makes the meaning explicit.
  const units: Record<string, string> = {
    एक: "1",
    એક: "1",
    ek: "1",
    दो: "2",
    दोन: "2",
    બે: "2",
    do: "2",
    तीन: "3",
    ત્રણ: "3",
    teen: "3",
    चार: "4",
    ચાર: "4",
    chaar: "4",
    पाँच: "5",
    पांच: "5",
    पाच: "5",
    પાંચ: "5",
    paanch: "5",
    छह: "6",
    सहा: "6",
    છ: "6",
    सात: "7",
    સાત: "7",
    आठ: "8",
    આઠ: "8",
    नौ: "9",
    नऊ: "9",
    નવ: "9",
    nau: "9",
    दस: "10",
    दहा: "10",
    દસ: "10",
    das: "10",
    बारह: "12",
    बारा: "12",
    બાર: "12",
    पंद्रह: "15",
    पंधरा: "15",
    પંદર: "15",
    बीस: "20",
    वीस: "20",
    વીસ: "20",
  };
  s = s.replace(
    /([\p{L}\p{M}]+)(?=\s+(?:लाख|લાખ|lakh|हजार|हज़ार|હજાર|haza{1,2}r|thousand))/gu,
    (word) => (Object.hasOwn(units, word) ? units[word] : word),
  );
  for (const [pattern, value] of [
    ["बासठ|बासष्ट|બાસઠ|baasath", "62"],
    ["पैंसठ|पासष्ट|પાંસઠ", "65"],
    ["ढाई|अडीच|અઢી", "2.5"],
    ["पचहत्तर|પંચોતેર|पंच्याहत्तर", "75"],
    ["साठ|સાઠ", "60"],
    ["पचास|पन्नास|પચાસ", "50"],
  ])
    s = s.replace(new RegExp(pattern, "g"), value);
  s = s.replace(
    /(\d+(?:\.\d+)?)\s*(लाख|લાખ|lakh|ह[जज़]+ार|હજાર|haza{1,2}r|thousand)/g,
    (_, n, u) => String(+n * (/लाख|લાખ|lakh/.test(u) ? 100000 : 1000)),
  );
  return s.trim();
}
export function answer(raw: string, binary: boolean) {
  const s = normalize(raw)
    .replace(/[.।?!]+$/, "")
    .trim()
    .replace(/\s+/g, " ");
  if (binary) {
    if (
      [
        "no",
        "नहीं",
        "नाही",
        "ના",
        "nahi",
        "nahin",
        "nhi",
        "जी नहीं",
        "नहीं जी",
        "नाही हो",
        "નથી",
        "ના જી",
        "ji nahi",
      ].includes(s)
    )
      return "0";
    if (
      [
        "yes",
        "हाँ",
        "हां",
        "होय",
        "हो",
        "હા",
        "haan",
        "han",
        "जी हाँ",
        "जी हां",
        "हाँ जी",
        "होय हो",
        "હા જી",
        "હા છે",
        "ji haan",
        "haan ji",
      ].includes(s)
    )
      return "1";
  } else if (/^\d+(\.\d{1,2})?$/.test(s)) return s;
}
export function parse(raw: string) {
  const s = normalize(raw);
  const f: Facts = {};
  for (const [key, re] of Object.entries({
    age: /(\d{1,3})\s*(?:years|साल|वर्ष|વર્ષ|saal)|(?:age|उम्र|वय|ઉંમર)\D{0,9}(\d{1,3})/,
    kcc: /(?:kcc|credit limit|क्रेडिट|ક્રેડિટ)\D{0,25}(\d+)/,
    annual: /(?:combined|joint|संयुक्त|एकूण|કુલ)\D{0,28}(\d+)/,
    pension: /(?:pension|पेंशन|पेन्शन|પેન્શન)\D{0,12}(\d+)/,
  })) {
    const m = s.match(re);
    if (m) f[key] = m[1] || m[2];
  }
  return f;
}
export function listen(
  locale: string,
  done: (s: string) => void,
  fail: () => void,
) {
  const api =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition;
  if (!api) return fail();
  try {
    const rec = new api();
    if (!("processLocally" in rec)) return fail();
    rec.processLocally = true;
    if (rec.processLocally !== true) return fail();
    rec.lang = locale;
    rec.onresult = (e: any) => done(e.results[0][0].transcript);
    rec.onerror = fail;
    rec.start();
    return rec;
  } catch {
    return fail();
  }
}
export function speak(s: string, lang: string) {
  if (!window.speechSynthesis) return false;
  const v = speechSynthesis
    .getVoices()
    .find((v) => v.localService && v.lang.startsWith(lang.slice(0, 2)));
  if (!v) return false;
  speechSynthesis.cancel();
  const msg = new SpeechSynthesisUtterance(s);
  msg.voice = v;
  msg.lang = lang;
  msg.rate = 0.85;
  speechSynthesis.speak(msg);
  return true;
}
