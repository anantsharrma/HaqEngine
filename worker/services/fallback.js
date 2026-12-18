import { assessment, numeric, questions, valid } from "../../src/services/catalog.ts";
import { langs, translate } from "../../src/rules.ts";
import { questionText } from "../../src/services/prompts.ts";

const helpText =
  "I can help screen government schemes, read pages aloud, and keep your checklist private. Type or speak what you need.|मैं सरकारी योजनाओं की जाँच, पृष्ठ पढ़ने और आपकी सूची सुरक्षित रखने में मदद कर सकता हूँ। जो चाहिए, लिखें या बोलें।|मी सरकारी योजनांची तपासणी, पाने वाचणे आणि तुमची यादी खाजगी ठेवण्यात मदत करू शकतो. हवे ते लिहा किंवा बोला.|હું સરકારી યોજનાઓની તપાસ, પાનાં વાંચવા અને તમારી યાદી ખાનગી રાખવામાં મદદ કરી શકું છું. જોઈતું હોય તે લખો કે બોલો.";

export function offlineSpeech(lang) {
  const index = Number.isInteger(lang) && langs[lang] ? lang : 0;
  return { transcript: "", lang: langs[index], fallback: "browser", offline: true };
}

export function offlineHelp(_env, b) {
  const lang = Number.isInteger(b?.lang) && b.lang >= 0 && b.lang < 4 ? b.lang : 0;
  return { say: translate(lang)(helpText), next: [], actions: [], offline: true };
}

export function offlineExtract(_db, b, extras = []) {
  const lang = Number.isInteger(b?.lang) && b.lang >= 0 && b.lang < 4 ? b.lang : 0;
  const message = String(b?.message || "").trim().slice(0, 300);
  const field = typeof b?.field === "string" ? b.field : "situation";
  const known = {
    ...(b?.context && typeof b.context === "object" && !Array.isArray(b.context)
      ? b.context
      : {}),
    ...(b?.known && typeof b.known === "object" && !Array.isArray(b.known)
      ? b.known
      : {}),
  };
  const facts = {};
  const lower = message.toLowerCase();
  const digits = message.replace(/,/g, "").match(/\d[\d.]*/);
  const yes = /\b(yes|haan|ha|ji)\b|हाँ|हां|हो|હા/i.test(lower);
  const no = /\b(no|nahi|nahin|na)\b|नहीं|नाही|ના/i.test(lower);
  if (numeric.includes(field) && digits) {
    const value = String(Math.round(Number(digits[0])));
    if (valid(field, value)) facts[field] = value;
  } else if ((questions[field] || field === "woman" || field === "resident") && (yes || no)) {
    facts[field] = yes && !no ? "1" : "0";
  }
  if (/woman|महिला|female/i.test(message) && !facts.woman) facts.woman = "1";
  if (!facts.age && digits && /(year|saal|साल|वर्ष|વર્ષ)/i.test(lower) && valid("age", digits[0]))
    facts.age = digits[0];
  const merged = { ...known, ...facts };
  const needed = assessment(merged, extras).needed.filter((k) => k in questions);
  const fallbackQuestion =
    "Tell me more about your household income and who needs support.|अपने परिवार की आय और किसे मदद चाहिए, बताइए।|तुमच्या कुटुंबाचे उत्पन्न आणि कोणाला मदत हवी आहे सांगा.|તમારા પરિવારની આવક અને કોને મદદ જોઈએ તે જણાવો.";
  const nextTopic =
    field === "situation" && !facts.age && needed.includes("age")
      ? "age"
      : needed[0] || "_state";
  const question =
    (nextTopic !== "_state" || questions[nextTopic] ? questionText(nextTopic, lang) : "") ||
    translate(fallbackQuestion, lang);
  return {
    facts,
    needs: message ? [message] : [],
    scope: "general",
    targets: [],
    uncovered: [],
    question,
    questionText: question,
    nextTopic,
    search: [],
    searchTerms: [],
    offline: true,
  };
}
