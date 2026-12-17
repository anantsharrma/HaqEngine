export type Facts = Record<string, string>;
export const langs = ["en-IN", "hi-IN", "mr-IN", "gu-IN"];
export const names = ["English", "हिन्दी", "मराठी", "ગુજરાતી"];
export function translate(lang: number) {
  return (s: string) => s.split("|")[lang] || s.split("|")[0];
}
export const schemes = [
  "Ujjwala • LPG|उज्ज्वला • गैस|उज्ज्वला • गॅस|ઉજ્જવલા • ગેસ",
  "Haryana • Old age allowance|हरियाणा • वृद्धावस्था भत्ता|हरियाणा • वृद्धापकाळ भत्ता|હરિયાણા • વૃદ્ધાવસ્થા ભથ્થું",
];
export const portals = [
  "https://www.pmuy.gov.in/ujjwala2.html",
  "https://socialjusticehry.gov.in/old-age-samman-allowance-scheme/",
];
const gaz =
  "https://cdnbbsr.s3waas.gov.in/s392bbd31f8e0e43a7da8a6295b251725f/uploads/";
export const sources = [
  "https://www.pmuy.gov.in/documents/Deprivation_Declaration_for_Poor_Households_English.pdf",
  gaz + "2023/04/2023041084.pdf",
  gaz + "2024/07/202407091260933721.pdf",
];
export const labels = {
  age: "Age in years|आयु (वर्ष)|वय (वर्षे)|ઉંમર (વર્ષ)",
  woman: "Woman applicant|महिला आवेदक|महिला अर्जदार|મહિલા અરજદાર",
  lpg: "Household already has LPG|परिवार में गैस कनेक्शन है|कुटुंबात गॅस जोडणी आहे|પરિવારમાં ગેસ કનેક્શન છે",
  monthly:
    "Highest individual monthly earnings ₹|सदस्यों में सबसे अधिक मासिक आय ₹|सदस्यांपैकी सर्वाधिक मासिक कमाई ₹|સભ્યોમાં સૌથી વધુ માસિક કમાણી ₹",
  professional:
    "Professional tax payer|व्यवसाय करदाता|व्यवसाय करदाता|વ્યવસાય કરદાતા",
  tax: "Income tax payer|आयकर दाता|आयकरदाता|આવકવેરો ભરે છે",
  employee:
    "Current government employee|वर्तमान सरकारी कर्मचारी|सध्या सरकारी कर्मचारी|હાલ સરકારી કર્મચારી",
  company:
    "Registered non-farm enterprise|पंजीकृत गैर-कृषि उद्यम|नोंदणीकृत बिगरशेती उद्योग|નોંધાયેલ બિનખેતી ઉદ્યોગ",
  kcc: "Kisan credit limit ₹ (none = 0)|किसान क्रेडिट सीमा ₹ (नहीं तो 0)|किसान क्रेडिट मर्यादा ₹ (नसल्यास 0)|કિસાન ક્રેડિટ મર્યાદા ₹ (ન હોય તો 0)",
  land: "Irrigated acres with one irrigation device|एक सिंचाई साधन सहित सिंचित एकड़|एका साधनाने सिंचित एकर|એક સાધન સાથે સિંચિત એકર",
  season:
    "Irrigated acres for 2+ crop seasons|दो या अधिक फसल मौसम के सिंचित एकड़|दोन किंवा अधिक हंगाम सिंचित एकर|બે કે વધુ ઋતુમાં સિંચિત એકર",
  total:
    "Acres with at least one irrigation device|कम से कम एक सिंचाई साधन सहित एकड़|किमान एक सिंचन साधन असलेले एकर|ઓછામાં ઓછા એક સિંચાઈ સાધન સાથે એકર",
  house:
    "Owned home carpet m² excluding government schemes|सरकारी योजना छोड़कर अपना घर, कारपेट वर्ग मी.|शासकीय घर वगळून स्वतःचे घर, चौरस मी.|સરકારી ઘર સિવાય પોતાનું ઘર, ચો.મી.",
  vehicle:
    "Motorized 3/4 wheeler or fishing boat|मोटर तिपहिया, चौपहिया या मछली पकड़ने की नाव|मोटार तीन/चारचाकी किंवा मासेमारी नौका|મોટર ત્રણ/ચાર પૈડાનું વાહન અથવા માછીમારી હોડી",
  equipment:
    "Mechanized 3/4 wheel farm equipment|तीन/चार पहिया कृषि मशीन|तीन/चार चाकी कृषी यंत्र|ત્રણ/ચાર પૈડાનું કૃષિ યંત્ર",
  resident:
    "Haryana resident and domicile|हरियाणा निवासी और मूल निवास|हरियाणा रहिवासी व अधिवास|હરિયાણા નિવાસી અને મૂળ વતની",
  annual:
    "Combined annual income with spouse ₹|पति-पत्नी की कुल वार्षिक आय ₹|जोडीदारासह वार्षिक उत्पन्न ₹|દંપતીની કુલ વાર્ષિક આવક ₹",
  pension:
    "Monthly pension or annuity ₹ (none = 0)|मासिक पेंशन या वार्षिकी ₹ (नहीं तो 0)|मासिक पेन्शन वा वार्षिकी ₹ (नसल्यास 0)|માસિક પેન્શન અથવા વાર્ષિકી ₹ (ન હોય તો 0)",
  retiree:
    "Retired from government, local/statutory body or government-owned and controlled organization|सरकारी, स्थानीय, वैधानिक या सरकारी स्वामित्व और नियंत्रण वाली संस्था से सेवानिवृत्त|सरकारी, स्थानिक, वैधानिक किंवा सरकारी मालकी व नियंत्रणातील संस्थेतून निवृत्त|સરકારી, સ્થાનિક, વૈધાનિક અથવા સરકારી માલિકી અને નિયંત્રણવાળી સંસ્થામાંથી નિવૃત્ત",
};
type Key = keyof typeof labels;
export const dates = ["2023-01-01", "2024-01-01", "2025-11-01"];
export function assess(f: Facts, id: number, version = 2) {
  const rows: { key: Key; rule: string; pass: boolean | null; ref: string }[] =
    [];
  function add(key: Key, rule: string, ok: (x: number) => boolean, ref = "") {
    const x = f[key],
      valid =
        rule === "?" || rule === "Y" || rule === "N"
          ? ["0", "1"].includes(x)
          : /^\d+(\.\d{1,2})?$/.test(x) &&
            Number(x) < 1e12 &&
            (key !== "age" || (Number(x) <= 125 && Number.isInteger(+x)));
    rows.push({ key, rule, pass: !valid ? null : ok(+x), ref });
  }
  let review = false,
    amount = 0;
  if (id === 0) {
    add("age", "≥ 18", (x) => x >= 18);
    add("woman", "Y", Boolean);
    const deny = (k: Key, n: number) => add(k, "N", (x) => !x, "§" + n);
    deny("lpg", 13);
    add("monthly", "≤ 10000", (x) => x <= 10000, "§1");
    deny("professional", 2);
    deny("tax", 3);
    deny("employee", 4);
    deny("company", 5);
    add("kcc", "≤ 50000", (x) => x <= 50000, "§6");
    add("land", "≤ 2.5", (x) => x <= 2.5, "§7");
    add("season", "< 5", (x) => x < 5, "§8");
    add("total", "< 7.5", (x) => x < 7.5, "§9");
    add("house", "≤ 30", (x) => x <= 30, "§10");
    deny("vehicle", 11);
    deny("equipment", 12);
  } else {
    add("age", "≥ 60", (x) => x >= 60);
    add("resident", "Y", Boolean);
    const cap = version ? 300000 : 200000;
    add("annual", "≤ " + cap, (x) => x <= cap, "05.04.23");
    add("pension", "≥ 0", (x) => x >= 0);
    if (+f.pension > 0) {
      review = true;
      if (version === 2 && +f.pension < 3200) {
        add("retiree", "?", () => true, "08.07.24");
        if (f.retiree === "1") {
          review = false;
          amount = +(3200 - Number(f.pension)).toFixed(2);
        }
      }
    }
  }
  const missing = rows.filter((r) => r.pass === null);
  const status = rows.some((r) => r.pass === false)
    ? "excluded"
    : missing.length
      ? "missing"
      : review
        ? "review"
        : "possible";
  return { rows, status, missing, amount: status === "possible" ? amount : 0 };
}
export function sample(id: number) {
  const f: Facts = {};
  for (const r of assess({}, id).rows) f[r.key] = r.rule === "Y" ? "1" : "0";
  return {
    ...f,
    age: "65",
    annual: "250000",
    monthly: "8000",
    pension: "2000",
    retiree: "1",
    kcc: "50000",
  };
}
