// These checks identify likely document types only. Never use them as proof of authenticity.
const checks = {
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
];
export const description = (key: Evidence) => checks[key][0];
export function checkEvidence(key: Evidence, text: string) {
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
