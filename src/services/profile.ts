import type { Facts } from "../rules.ts";

export const states =
  "Andaman and Nicobar Islands|Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chandigarh|Chhattisgarh|Dadra and Nagar Haveli and Daman and Diu|Delhi|Goa|Gujarat|Haryana|Himachal Pradesh|Jammu and Kashmir|Jharkhand|Karnataka|Kerala|Ladakh|Lakshadweep|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Puducherry|Punjab|Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|Uttar Pradesh|Uttarakhand|West Bengal".split(
    "|",
  );
export const profileFields: Record<string, [string, string[]?]> = {
  _state: ["Current state or UT|वर्तमान राज्य|सध्याचे राज्य|વર્તમાન રાજ્ય", states],
  _district: ["Current district|वर्तमान जिला|सध्याचा जिल्हा|વર્તમાન જિલ્લો"],
  _area: ["Area|क्षेत्र|परिसर|વિસ્તાર", ["Rural", "Urban"]],
  _home: ["Hometown|गृहनगर|मूळ गाव|વતન"],
  _domicile: [
    "Legal domicile state or UT|मूल निवास राज्य|अधिवास राज्य|કાયદેસર મૂળ નિવાસ રાજ્ય",
    states,
  ],
  _work: [
    "Work or study status|रोज़गार या पढ़ाई|काम किंवा शिक्षण|કામ અથવા અભ્યાસ",
    [
      "Student",
      "Salaried",
      "Self-employed",
      "Daily wage",
      "Farmer",
      "Unemployed",
      "Retired",
      "Other",
    ],
  ],
  _category: [
    "Caste or social category|सामाजिक श्रेणी|सामाजिक प्रवर्ग|સામાજિક વર્ગ",
    ["SC", "ST", "OBC", "General", "Other"],
  ],
  _religion: ["Religion|धर्म|धर्म|ધર્મ"],
  _ethnicity: [
    "Ethnic or community identity|जातीय पहचान|समुदाय ओळख|સમુદાયની ઓળખ",
  ],
};
export function profileValue(k: string, v: unknown) {
  if (k === "_discovery") return v === "1";
  if (!Object.hasOwn(profileFields, k) || typeof v !== "string") return false;
  const options = profileFields[k][1];
  return options
    ? options.includes(v)
    : v.trim() === v && /^[\p{L}][\p{L}\p{M} .’'-]{0,53}$/u.test(v);
}
export function residence(f: Facts) {
  if ([f._state, f._domicile].some((x) => x && x !== "Haryana")) return "0";
  if (f._state === "Haryana" && f._domicile === "Haryana") return "1";
  return f.resident;
}
export const profileKeys = [
  "age",
  "woman",
  "bank",
  "informal",
  "earnings",
  "family",
  "children",
  "houseIncome",
  "postMatric",
  "solar",
];
