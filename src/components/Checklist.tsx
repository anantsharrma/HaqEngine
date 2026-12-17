import React, { useState } from "react";
export default function Checklist({ t }: { t: (s: string) => string }) {
  const [items, set] = useState<string[]>([]);
  const list = [
    "Applicant identity|पहचान|ओळख|ઓળખ",
    "Address evidence|पते का प्रमाण|पत्त्याचा पुरावा|સરનામું",
    "Household details|परिवार विवरण|कुटुंब माहिती|પરિવાર",
    "Bank proof|बैंक प्रमाण|बँक पुरावा|બેંક પુરાવો",
    "Deprivation declaration|वंचना घोषणा|वंचितता घोषणा|ઘોષણા",
  ];
  return (
    <details className="panel">
      <summary>
        {t("Distributor checklist|वितरक सूची|वितरक यादी|વિતરક યાદી")} ·{" "}
        {items.length}/5
      </summary>
      <p>
        {t(
          "Self-check only. The distributor verifies authenticity.|केवल स्व-जाँच। वितरक सत्यापन करेगा।|फक्त स्वतःची तपासणी. वितरक पडताळेल.|સ્વતપાસ. વિતરક ખરાઈ કરશે.",
        )}
      </p>
      {list.map((k) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={items.includes(k)}
            onChange={(e) =>
              set(
                e.target.checked ? [...items, k] : items.filter((v) => v !== k),
              )
            }
          />{" "}
          {t(k)}
        </label>
      ))}
    </details>
  );
}
