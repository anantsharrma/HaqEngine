import { assess, labels, portals, schemes, type Facts } from "../rules.ts";
export const questions = {
  ...labels,
  citizen:
    "Are you an Indian citizen?|क्या आप भारतीय नागरिक हैं?|तुम्ही भारतीय नागरिक आहात का?|શું તમે ભારતીય નાગરિક છો?",
  everTax:
    "Are you now or have you ever been an income tax payer?|क्या आप अभी या पहले आयकरदाता रहे हैं?|तुम्ही आता किंवा पूर्वी आयकरदाता होता का?|શું તમે હાલ કે પહેલાં આવકવેરો ભરતા હતા?",
  informal:
    "Do you work in the unorganised sector?|क्या आप असंगठित क्षेत्र में काम करते हैं?|तुम्ही असंघटित क्षेत्रात काम करता का?|શું તમે અસંગઠિત ક્ષેત્રમાં કામ કરો છો?",
  insured:
    "Are you covered by EPFO, ESIC or NPS?|क्या आप ईपीएफओ, ईएसआईसी या एनपीएस से जुड़े हैं?|तुम्ही ईपीएफओ, ईएसआयसी किंवा एनपीएसचे सदस्य आहात का?|શું તમે ઈપીએફઓ, ઈએસઆઈસી અથવા એનપીએસમાં છો?",
  earnings:
    "What is your own monthly income in rupees?|आपकी व्यक्तिगत मासिक कमाई कितने रुपये है?|तुमचे स्वतःचे मासिक उत्पन्न किती रुपये आहे?|તમારી પોતાની માસિક આવક કેટલા રૂપિયા છે?",

  bank: "Do you have an individual bank or post office account?|क्या आपका बैंक या डाकघर में व्यक्तिगत खाता है?|बँक किंवा पोस्टात वैयक्तिक खाते आहे का?|તમારું બેંક અથવા પોસ્ટમાં વ્યક્તિગત ખાતું છે?",
  debit:
    "Would you allow annual premium auto-debit? This answer gives no authorization.|सालाना प्रीमियम की स्वतः कटौती स्वीकार है? यह अनुमति नहीं है।|वार्षिक हप्ता आपोआप भरणे चालेल का? ही परवानगी नाही.|વાર્ષિક પ્રીમિયમ આપમેળે કપાય તે ચાલશે? આ મંજૂરી નથી.",
  family:
    "How many people live in your household, including you?|आपको मिलाकर परिवार में कितने लोग हैं?|तुमच्यासह घरात किती लोक आहेत?|તમારા સહિત ઘરમાં કેટલા લોકો છે?",
  children:
    "How many dependants are under 18?|कितने आश्रित 18 साल से छोटे हैं?|१८ वर्षांखालील किती अवलंबित आहेत?|૧૮ વર્ષથી ઓછી ઉંમરના કેટલા આશ્રિત છે?",
};
export const numeric = [
  "earnings",
  "age",
  "annual",
  "monthly",
  "kcc",
  "pension",
  "land",
  "season",
  "total",
  "house",
  "family",
  "children",
];
export function valid(k: string, v: unknown) {
  if (!Object.hasOwn(questions, k) || typeof v !== "string") return false;
  if (!numeric.includes(k)) return v === "0" || v === "1";
  return (
    /^\d{1,11}(\.\d{1,2})?$/.test(v) &&
    (!["age", "family", "children"].includes(k) ||
      (Number.isInteger(+v) && +v <= 125 && (k !== "family" || +v > 0)))
  );
}
export type Extra = {
  title: string;
  url: string;
  rules: Record<string, [number, number]>;
  rev: number;
};
export function screen(f: Facts, extras: Extra[] = []) {
  const rows: Array<
    Pick<Extra, "title" | "url" | "rev"> & {
      status: string;
      rules?: Extra["rules"];
    }
  > = schemes.map((title, i) => ({
    title,
    url: portals[i],
    status: assess(f, i).status,
    rev: 1,
  }));
  const extra: Extra[] = [
    {
      title:
        "PMSBY · Accident cover|PMSBY · दुर्घटना बीमा|PMSBY · अपघात विमा|PMSBY · અકસ્માત વીમો",
      url: "https://jansuraksha.gov.in/Forms-PMSBY.aspx",
      rules: { age: [18, 70], bank: [1, 1], debit: [1, 1] },
      rev: 1,
    },
    {
      title:
        "PMJJBY · Life cover|PMJJBY · जीवन बीमा|PMJJBY · जीवन विमा|PMJJBY · જીવન વીમો",
      url: "https://jansuraksha.gov.in/Forms-PMJJBY.aspx",
      rules: { age: [18, 50], bank: [1, 1], debit: [1, 1] },
      rev: 1,
    },
    {
      title: "Atal Pension Yojana|अटल पेंशन योजना|अटल पेन्शन योजना|અટલ પેન્શન યોજના",
      url: "https://financialservices.gov.in/atal-pension-yojana",
      rules: { age: [18, 40], bank: [1, 1], citizen: [1, 1], everTax: [0, 0] },
      rev: 1,
    },
    {
      title: "Jan Dhan · Basic account|जन धन खाता|जन धन खाते|જન ધન ખાતું",
      url: "https://www.pmjdy.gov.in/scheme",
      rules: { bank: [0, 0] },
      rev: 1,
    },
    {
      title:
        "PM Shram Yogi Maan-dhan|प्रधानमंत्री श्रम योगी मानधन|प्रधानमंत्री श्रम योगी मानधन|પ્રધાનમંત્રી શ્રમ યોગી માનધન",
      url: "https://www.labour.gov.in/offerings/schemes-and-services/details/pm-sym-QTOzATMtQWa",
      rules: {
        age: [18, 40],
        informal: [1, 1],
        earnings: [0, 15000],
        insured: [0, 0],
        tax: [0, 0],
        bank: [1, 1],
      },
      rev: 1,
    },
    ...extras,
  ];
  for (const x of extra) {
    const tests = Object.entries(x.rules).map(([k, [min, max]]) =>
      !valid(k, f[k]) ? null : +f[k] >= min && +f[k] <= max,
    );
    rows.push({
      ...x,
      status: tests.includes(false)
        ? "excluded"
        : tests.includes(null)
          ? "missing"
          : "possible",
    });
  }
  return rows;
}

// One decision path for the browser, scheduled scans and server-side checks.
export function assessment(f: Facts, extras: Extra[] = []) {
  const targets = f._focus?.split("|");
  const rows = screen(f, extras)
    .map((row, i) => ({ ...row, i }))
    .filter((row) => !targets || targets.includes(row.url));
  const needed = new Set<string>();
  for (const row of rows) {
    if (row.status !== "missing") continue;
    if (row.i < 2)
      for (const item of assess(f, row.i).missing) needed.add(item.key);
    else
      for (const key of Object.keys(row.rules || {}))
        if (!valid(key, f[key])) needed.add(key);
  }
  const complete = rows.length > 0 && needed.size === 0;
  return {
    needed: [...needed],
    complete,
    matches: complete ? rows.filter((r) => r.status === "possible") : [],
    manual: complete && rows.some((r) => r.status === "review"),
  };
}

// Only public, reviewed scheme URLs can define the scope of a saved check.
export function validFocus(value: unknown, extras: Extra[] = []) {
  if (typeof value !== "string" || !value || value.length > 3000) return false;
  const allowed = new Set(screen({}, extras).map((row) => row.url));
  const targets = value.split("|");
  return targets.length <= 12 && targets.every((url) => allowed.has(url));
}
