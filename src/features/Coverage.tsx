import React, { useEffect, useState } from "react";
import { api } from "../services/api";
import { translate } from "../rules";
type Source = {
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
    (s) => s.failed || !s.checked || Date.now() - s.checked > 73 * 3600000,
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
              {s.failed
                ? t("Unavailable · |अनुपलब्ध · |अनुपलब्ध · |અનુપલબ્ધ · ")
                : ""}
              {s.checked
                ? new Date(s.checked).toLocaleString()
                : t("Pending|लंबित|बाकी|બાકી")}
            </small>
          </div>
        ))}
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
