import type { Facts } from "./rules";
function normalize(raw: string) {
  let s = raw
    .toLowerCase()
    .replace(/,/g, "")
    .replace(/[०-९૦-૯]/g, (n) => String((n.charCodeAt(0) - 2406) % 128));
  for (const [pattern, value] of [
    ["बासठ|बासष्ट|બાસઠ|baasath", "62"],
    ["पैंसठ|पासष्ट|પાંસઠ", "65"],
    ["ढाई|अडीच|અઢી", "2.5"],
    ["पचहत्तर|પંચોતેર|पंच्याहत्तर", "75"],
    ["साठ|સાઠ|saath", "60"],
    ["पचास|पन्नास|પચાસ", "50"],
  ])
    s = s.replace(new RegExp(pattern, "g"), value);
  s = s.replace(
    /(\d+(?:\.\d+)?)\s*(लाख|લાખ|lakh|ह[जज़]+ार|હજાર|hazaar|thousand)/g,
    (_, n, u) => String(+n * (/लाख|લાખ|lakh/.test(u) ? 100000 : 1000)),
  );
  return s.trim();
}
export function answer(raw: string, binary: boolean) {
  const s = normalize(raw).replace(/[.।?!]+$/, "");
  if (binary) {
    if (["no", "नहीं", "नाही", "ના", "nahi"].includes(s)) return "0";
    if (["yes", "हाँ", "हां", "होय", "हो", "હા", "haan"].includes(s)) return "1";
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
