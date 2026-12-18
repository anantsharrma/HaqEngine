// These checks identify likely document types only. Never use them as proof of authenticity.
const checks = {
  studentCard: [
    "Student ID or smart card|विद्यार्थी पहचान पत्र या स्मार्ट कार्ड|विद्यार्थी ओळखपत्र किंवा स्मार्ट कार्ड|વિદ્યાર્થી ઓળખપત્ર કે સ્માર્ટ કાર્ડ",
    "student|विद्यार्थी|छात्र|વિદ્યાર્થી|smart card",
    "identity|id card|roll no|enrol|admission no|पहचान|परिचय|ओळख|ઓળખ",
  ],
  scheduleIII: [
    "Institution-certified Schedule III|संस्थान से प्रमाणित शिड्यूल III|संस्थेने प्रमाणित केलेले शेड्यूल III|સંસ્થાએ પ્રમાણિત કરેલું શિડ્યૂલ III",
    "schedule[ -]*(iii|3)|शिड्यूल|शेड्यूल|શિડ્યૂલ",
    "student|institution|विद्यार्थी|छात्र|વિદ્યાર્થી",
  ],

  landRecord: [
    "Land record",
    "land record|khatauni|khasra|सातबारा|7/12",
    "survey|plot|owner|area|गट|क्षेत्र",
  ],
  residence: [
    "Residence evidence",
    "domicile|residen|अधिवास|रहिवासी",
    "maharashtra|महाराष्ट्र",
  ],
  electricity: [
    "Domestic electricity bill",
    "electricity|discom|विद्युत",
    "consumer|bill|बिल",
  ],
  income: ["Income certificate", "income|आय", "certificate|प्रमाण"],
  category: [
    "Category certificate",
    "scheduled|caste|tribe|जाति",
    "certificate|प्रमाण",
  ],
  study: [
    "Admission or study record",
    "student|admission|विद्यार्थी",
    "school|college|university|institute",
  ],
  identity: [
    "Applicant and adult family Aadhaar copies",
    "aadhaar|आधार|uidai",
    "government of india|भारत सरकार|date of birth|dob|जन्म",
  ],
  address: [
    "Address proof if different",
    "address|पता|निवास",
    "pin code|pincode|\\b[1-9]\\d{5}\\b",
  ],
  family: [
    "Household record or migrant declaration",
    "ration|राशन|family composition|self.declaration|परिवार",
    "member|सदस्य|family|परिवार",
  ],
  bank: ["Bank record", "bank|बैंक|post office|डाकघर", "ifsc|account|खाता"],
  declaration: [
    "Deprivation declaration",
    "deprivation|वंचना",
    "declaration|घोषणा",
  ],
  kyc: ["KYC form", "kyc|know your customer", "lpg|petroleum|उज्ज्वला"],
  haryana: [
    "Family ID record for review",
    "parivar pehchan|family id|परिवार पहचान",
    "haryana|हरियाणा",
  ],
  accident: [
    "PMSBY consent form",
    "pmsby|suraksha bima|सुरक्षा बीमा",
    "consent|debit|सहमति",
  ],
  life: [
    "PMJJBY consent form",
    "pmjjby|jeevan jyoti|जीवन ज्योति",
    "consent|debit|सहमति",
  ],
} as const;
export type Evidence = keyof typeof checks;
export const requirements: Evidence[][] = [
  ["kyc", "identity", "address", "family", "bank", "declaration"],
  ["haryana"],
  ["accident", "bank"],
  ["life", "bank"],
  ["bank"],
  ["address"],
  ["bank"],
  ["electricity", "bank"],
  ["study", "income", "category", "bank"],
  ["study", "income", "category", "bank"],
  ["landRecord", "bank"],
  ["residence", "income", "bank"],
  ["studentCard", "scheduleIII"],
];
export const description = (key: Evidence) => checks[key][0];
export function checkEvidence(key: Evidence, text: string) {
  if (text.includes("\f"))
    return text.split("\f").some((page) => checkPage(key, page));
  return checkPage(key, text);
}
function checkPage(key: Evidence, text: string) {
  const normalized = text
    .slice(0, 100000)
    .normalize("NFKC")
    .replace(/\s+/g, " ");
  return (
    normalized.trim().length >= 24 &&
    checks[key]
      .slice(1)
      .every((pattern) => new RegExp(pattern, "i").test(normalized))
  );
}

// Only labelled expiry dates, in day-first or ISO format. Ambiguous OCR stays manual.
export function expiry(text: string, today = new Date()) {
  const dates = [
    ...text.matchAll(
      /(?:valid (?:up ?to|until|till|through)|expir(?:y|ation)(?: date)?|expires(?: on)?)\s*[:.-]?\s*(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})\b/gi,
    ),
  ].map((m) => parseDate(m, today));
  if (dates.includes("expired")) return "expired";
  if (dates.includes("unclear")) return "unclear";
  return dates[0];
}
function parseDate(m: RegExpMatchArray, today: Date) {
  const [, a, b, c] = m;
  const [d, y] = a.length === 4 ? [c, a] : [a, c];
  if (y.length !== 4 || d.length > 2) return "unclear";
  const end = new Date(+y, +b - 1, +d);
  if (
    end.getFullYear() !== +y ||
    end.getMonth() !== +b - 1 ||
    end.getDate() !== +d
  )
    return "unclear";
  return end < new Date(today.getFullYear(), today.getMonth(), today.getDate())
    ? "expired"
    : "current";
}

// Compare only an explicit annual figure. Never echo OCR values into notifications or logs.
export function incomeConflict(text: string, expected?: string) {
  if (!expected || !Number.isFinite(+expected)) return false;
  const normalized = text.replace(/[०-९૦-૯]/gu, (d) =>
    String(d.charCodeAt(0) - (d < "૦" ? 0x966 : 0xae6)),
  );
  const amounts = normalized.matchAll(
    /(?:annual (?:family |household )?income|वार्षिक आय|वार्षिक उत्पन्न|વાર્ષિક આવક)\s*(?:is|:|=|-)?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)(?![\d,.]|\s*(?:lakh|lac|crore|लाख|લાખ))/giu,
  );
  return Array.from(amounts).some(
    (m) =>
      /^\d+(?:,\d{2,3})*(?:\.\d{1,2})?$/.test(m[1]) &&
      Number(m[1].replaceAll(",", "")) !== +expected,
  );
}
