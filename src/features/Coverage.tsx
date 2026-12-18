import React, { useEffect, useState } from "react";
import { api } from "../services/api";
import { translate } from "../rules";
const labels: Record<string, string> = {
  income: "Income|आय|उत्पन्न|આવક",
  age: "Age|आयु|वय|ઉંમર",
  documents: "Documents|दस्तावेज|कागदपत्रे|દસ્તાવેજો",
  deadline: "Deadline|अंतिम तिथि|मुदत|સમયમર્યાદા",
  payment: "Payment|भुगतान|रक्कम|ચુકવણી",
};
type Source = {
  topics?: string[];
  url: string;
  owner: string;
  checked: number;
  changed: number;
  failed: number;
};
export function Coverage({
  matches,
  l,
}: {
  matches: { url: string; title: string }[];
  l: number;
}) {
  const [data, set] = useState<{ sources: Source[]; count: number } | null>(
      null,
    ),
    t = translate(l);
  useEffect(() => {
    api("coverage")
      .then(set)
      .catch(() => set(null));
  }, []);
  const related =
    data?.sources.filter((s) => matches.some((m) => m.url === s.owner)) || [];
  const changes = related.filter((s) => s.changed);
  const issues = related.filter(
    (s) => s.failed || !s.checked || Date.now() - s.checked > 72 * 3600000,
  );
  return (
    <div className="coverage">
      {!!changes.length && (
        <p role="status">
          {t(
            "Official sources changed. Confirm the latest rules before applying.|आधिकारिक स्रोत बदले हैं। आवेदन से पहले नियम जाँचें।|अधिकृत स्रोत बदलले. अर्जापूर्वी नियम तपासा.|સત્તાવાર સ્રોત બદલાયા છે. અરજી પહેલાં નિયમો તપાસો.",
          )}
        </p>
      )}
      <details>
        <summary>
          {t("Sources and changes|स्रोत और बदलाव|स्रोत आणि बदल|સ્રોત અને ફેરફાર")} ·{" "}
          {changes.length} {t("flagged|बदलाव|बदल|ફેરફાર")}
        </summary>
        <p>
          {!data || !related.length
            ? t(
                "No recent source check available.|हाल की जाँच उपलब्ध नहीं।|अलीकडील तपासणी उपलब्ध नाही.|તાજેતરની તપાસ ઉપલબ્ધ નથી.",
              )
            : issues.length +
              " " +
              t("checks pending or overdue|जाँच बाकी|तपासण्या बाकी|તપાસ બાકી")}
        </p>
        {!!issues.length && (
          <p role="status">
            {t(
              "Partial coverage. Check the latest notice with the issuing department. A reachable reference does not confirm every amendment.|कुछ स्रोत उपलब्ध नहीं हैं। विभाग की नई सूचना देखें।|काही स्रोत उपलब्ध नाहीत. विभागाची ताजी सूचना पहा.|કેટલાક સ્રોત ઉપલબ્ધ નથી. વિભાગની નવી સૂચના જુઓ.",
            )}
          </p>
        )}
        {related.map((s) => (
          <div key={s.url}>
            <a href={s.url} rel="noreferrer" target="_blank">
              {t(matches.find((m) => m.url === s.owner)!.title)} ·{" "}
              {new URL(s.url).hostname} ↗
            </a>
            <small>
              {s.changed
                ? t(
                    "Change under review · |बदलाव की समीक्षा · |बदल तपासत आहोत · |ફેરફારની સમીક્ષા · ",
                  )
                : ""}
              {s.topics?.length
                ? s.topics.map((k) => t(labels[k] || k)).join(", ") + " · "
                : ""}
              {s.failed
                ? t("Unavailable · |अनुपलब्ध · |अनुपलब्ध · |અનુપલબ્ધ · ")
                : ""}
              {s.checked
                ? new Date(s.checked).toLocaleString()
                : t("Pending|लंबित|बाकी|બાકી")}
            </small>
          </div>
        ))}
        <p>
          <a
            href="https://www.india.gov.in/my-government/schemes"
            target="_blank"
            rel="noreferrer"
          >
            {t(
              "National Portal of India · Schemes|राष्ट्रीय पोर्टल · योजनाएँ|राष्ट्रीय पोर्टल · योजना|રાષ્ટ્રીય પોર્ટલ · યોજનાઓ",
            )}{" "}
            ↗
          </a>
        </p>
        <a
          href="https://www.myscheme.gov.in/search"
          target="_blank"
          rel="noreferrer"
        >
          {t(
            "Explore the wider government directory|सरकारी सूची देखें|सरकारी यादी पहा|સરકારી યાદી જુઓ",
          )}{" "}
          ↗
        </a>
      </details>
    </div>
  );
}
