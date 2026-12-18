import React, { useEffect, useState } from "react";
import { Contrast } from "lucide-react";
import { translate } from "../rules";

export function ReadingTools({ l, title }: { l: number; title: string }) {
  const t = translate(l);
  const [scale, setScale] = useState(() =>
    Math.min(150, Math.max(90, Number(localStorage.textScale) || 100)),
  );
  const [dark, setDark] = useState(() => localStorage.highContrast === "1");
  useEffect(() => {
    document.title = title + " · HaqEngine";
  }, [title]);
  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = scale + "%";
    root.classList.toggle("highContrast", dark);
    root.classList.toggle("largeType", scale > 110);
    localStorage.textScale = String(scale);
    localStorage.highContrast = dark ? "1" : "0";
  }, [scale, dark]);
  return (
    <div
      className="reading"
      role="region"
      aria-label={t("Reading settings|पढ़ने के विकल्प|वाचन पर्याय|વાંચન વિકલ્પો")}
    >
      <div className="readingInner">
        <a
          href="#content"
          onClick={(e) => {
            e.preventDefault();
            const main = document.getElementById("content");
            main?.focus({ preventScroll: true });
            main?.scrollIntoView({ block: "start" });
          }}
        >
          {t(
            "Skip to content|मुख्य सामग्री पर जाएँ|मुख्य मजकुरावर जा|મુખ્ય સામગ્રી પર જાઓ",
          )}
        </a>
        <span className="independent">
          {t(
            "Independent scheme finder|स्वतंत्र योजना खोज सेवा|स्वतंत्र योजना शोध सेवा|સ્વતંત્ર યોજના શોધ સેવા",
          )}
        </span>
        <div>
          <button
            aria-label={
              "A− · " +
              t("Decrease text size|अक्षर छोटे करें|अक्षरे लहान करा|અક્ષર નાના કરો")
            }
            disabled={scale <= 90}
            onClick={() => setScale(scale - 10)}
          >
            A−
          </button>
          <button
            aria-label={
              "A · " + t("Reset text size|सामान्य आकार|मूळ आकार|સામાન્ય કદ")
            }
            onClick={() => setScale(100)}
          >
            A
          </button>
          <button
            aria-label={
              "A+ · " +
              t("Increase text size|अक्षर बड़े करें|अक्षरे मोठी करा|અક્ષર મોટા કરો")
            }
            disabled={scale >= 150}
            onClick={() => setScale(scale + 10)}
          >
            A+
          </button>
          <button
            className="contrastSwitch"
            aria-pressed={dark}
            aria-label={t(
              "High contrast|उच्च कंट्रास्ट|उच्च विरोधाभास|ઉચ્ચ કોન્ટ્રાસ્ટ",
            )}
            onClick={() => setDark(!dark)}
          >
            <Contrast size={17} />
          </button>
        </div>
        <span className="srText" role="status">
          {scale}%
        </span>
      </div>
    </div>
  );
}
