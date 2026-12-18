import { BusOrders } from "./JaipurBus";
import { jaipurUrl } from "../services/catalog";
import React, { useState } from "react";
import {
  requirements,
  description,
  incomeConflict,
  expiry,
  checkEvidence,
  type Evidence,
} from "../services/evidence";
import { extract } from "../documents";
import { translate } from "../rules";
function Check({
  kind,
  l,
  expected,
}: {
  expected?: string;
  kind: Evidence;
  l: number;
}) {
  const [result, set] = useState(""),
    t = translate(l);
  return (
    <div className="proofRow">
      <label>
        {t(description(kind))}
        <input
          type="file"
          disabled={result === "…"}
          accept="application/pdf,image/jpeg,image/png"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            set("…");
            try {
              const text = await extract(file);
              const date = expiry(text);
              set(
                date === "expired"
                  ? t(
                      "Possible expiry · check renewal before applying|वैधता जाँचें, नवीनीकरण आवश्यक हो सकता है|मुदत तपासा|સમયમર્યાદા તપાસો",
                    )
                  : date === "unclear"
                    ? t(
                        "Check expiry date manually|तारीख जाँचें|तारीख तपासा|તારીખ તપાસો",
                      )
                    : kind === "income" && incomeConflict(text, expected)
                      ? t(
                          "Income differs from your answer. Check the year and whose income is shown.|आय अलग है। वर्ष और व्यक्ति जाँचें।|उत्पन्न वेगळे आहे. वर्ष व व्यक्ती तपासा.|આવક અલગ છે. વર્ષ અને વ્યક્તિ તપાસો.",
                        )
                      : checkEvidence(kind, text)
                        ? kind === "scheduleIII"
                          ? t(
                              "Form detected. Check filled details, signature and institution seal manually.|फ़ॉर्म मिला। भरी जानकारी, हस्ताक्षर और मुहर खुद जाँचें।|माहिती, सही व शिक्का तपासा.|વિગતો, સહી અને સિક્કો તપાસો.",
                            )
                          : t(
                              "Text matches document type|प्रकार मेल खाता है|प्रकार जुळतो|પ્રકાર મેળ ખાય છે",
                            )
                        : t(
                            "Check manually · expected text missing|खुद जाँचें|स्वतः तपासा|જાતે તપાસો",
                          ),
              );
            } catch {
              set(
                t(
                  "Unreadable or unsupported file|फ़ाइल नहीं पढ़ सके|फाइल वाचता आली नाही|ફાઇલ વાંચી શકાઈ નથી",
                ),
              );
            }
          }}
        />
      </label>
      <small role="status">{result}</small>
    </div>
  );
}
export function Documents({
  facts = {},
  matches,
  l,
}: {
  facts?: Record<string, string>;
  matches: { i: number; url: string; title: string }[];
  l: number;
}) {
  const t = translate(l);
  return (
    <section className="panel documentReview">
      <h2>{t("Check your documents|दस्तावेज़ जाँचें|कागदपत्रे तपासा|દસ્તાવેજ તપાસો")}</h2>
      <p>
        {t(
          "Local check only · PDF, JPEG or PNG up to 8 MB. All pages checked, up to five per PDF. This cannot verify authenticity, signatures or official acceptance. Confirm requirements with the issuer.|जाँच इसी डिवाइस पर, पाँच पृष्ठों तक है। यह आधिकारिक सत्यापन नहीं है।|तपासणी उपकरणावर पाच पानांपर्यंत होते. हे अधिकृत सत्यापन नाही.|પાંચ પાનાં સુધીની સ્થાનિક તપાસ. આ સત્તાવાર ચકાસણી નથી.",
        )}
      </p>
      {matches.map((m) => (
        <details key={m.url} open={matches.length === 1}>
          <summary>{t(m.title)}</summary>
          {m.url === jaipurUrl && <BusOrders t={t} />}
          {requirements[m.i]?.map((kind) => (
            <Check
              expected={m.i === 8 ? facts.guardianIncome : facts.houseIncome}
              kind={kind}
              l={l}
              key={kind}
            />
          ))}
          <a href={m.url} target="_blank" rel="noreferrer">
            {t(
              "Check requirements and apply with the provider|आधिकारिक प्रक्रिया देखें|अधिकृत प्रक्रिया पहा|સત્તાવાર પ્રક્રિયા જુઓ",
            )}{" "}
            ↗
          </a>
        </details>
      ))}
    </section>
  );
}
