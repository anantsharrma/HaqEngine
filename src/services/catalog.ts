import { assess, labels, portals, schemes, type Facts } from "../rules.ts";
export const questions = {
  ...labels,
  bank: "Do you have an individual bank or post office account?|क्या आपका बैंक या डाकघर में व्यक्तिगत खाता है?|बँक किंवा पोस्टात वैयक्तिक खाते आहे का?|તમારું બેંક અથવા પોસ્ટમાં વ્યક્તિગત ખાતું છે?",
  debit:
    "Would you allow annual premium auto-debit? This answer gives no authorization.|सालाना प्रीमियम की स्वतः कटौती स्वीकार है? यह अनुमति नहीं है।|वार्षिक हप्ता आपोआप भरणे चालेल का? ही परवानगी नाही.|વાર્ષિક પ્રીમિયમ આપમેળે કપાય તે ચાલશે? આ મંજૂરી નથી.",
  family:
    "How many people live in your household, including you?|आपको मिलाकर परिवार में कितने लोग हैं?|तुमच्यासह घरात किती लोक आहेत?|તમારા સહિત ઘરમાં કેટલા લોકો છે?",
  children:
    "How many dependants are under 18?|कितने आश्रित 18 साल से छोटे हैं?|१८ वर्षांखालील किती अवलंबित आहेत?|૧૮ વર્ષથી ઓછી ઉંમરના કેટલા આશ્રિત છે?",
};
export const numeric = [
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
  const rows = screen(f, extras).map((row, i) => ({ ...row, i }));
  const needed = new Set<string>();
  for (const row of rows) {
    if (row.status !== "missing") continue;
    if (row.i < 2)
      for (const item of assess(f, row.i).missing) needed.add(item.key);
    else
      for (const key of Object.keys(row.rules || {}))
        if (!valid(key, f[key])) needed.add(key);
  }
  const complete = needed.size === 0;
  return {
    needed: [...needed],
    complete,
    matches: complete ? rows.filter((r) => r.status === "possible") : [],
    manual: complete && rows.some((r) => r.status === "review"),
  };
}
