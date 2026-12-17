import Checklist from "./components/Checklist";
import React, { useState as state } from "react";
import { extract, form } from "./documents";
import { portals } from "./rules";
export default function Docs({
  t,
  age,
  ready,
  back,
}: {
  t: (s: string) => string;
  age?: string;
  ready: boolean;
  back: () => void;
}) {
  const [first, A] = state(""),
    [last, B] = state(""),
    [dob, C] = state(""),
    [busy, W] = state(false),
    [raw, R] = state(""),
    [ok, O] = state(false),
    [err, E] = state(false);
  function load(text: string) {
    R(text);
    O(false);
    const m = text.match(/(?:name|नाम|नाव|નામ)\s*[:：]\s*([a-z]+) +([a-z]+)/i);
    A(m?.[1].toUpperCase() || "");
    B(m?.[2].toUpperCase() || "");
    C(text.match(/\b\d{4}-\d\d-\d\d\b/)?.[0] || "");
  }
  const d = new Date(dob + "T00:00:00Z"),
    now = new Date();
  const years =
    now.getUTCFullYear() -
    d.getUTCFullYear() -
    Number(now.toISOString().slice(5, 10) < dob.slice(5));
  const conflict =
    !!dob && (!Number.isFinite(years) || d > now || years !== Number(age));
  return (
    <>
      <h1>{t("Ujjwala draft|उज्ज्वला प्रारूप|उज्ज्वला मसुदा|ઉજ્જવલા ડ્રાફ્ટ")}</h1>
      {!ready && (
        <button className="primary" onClick={back}>
          {t(
            "Check eligibility first|पहले पात्रता जाँचें|आधी पात्रता तपासा|પહેલાં પાત્રતા તપાસો",
          )}
        </button>
      )}
      <section className="panel">
        <p>
          {t(
            "Use a sample file. Only the first page is read on this device.|केवल पहला पृष्ठ • काल्पनिक डेटा • स्थानीय जाँच|फक्त पहिले पान • काल्पनिक माहिती • स्थानिक तपासणी|ફક્ત પ્રથમ પાનું • કાલ્પનિક માહિતી • સ્થાનિક તપાસ",
          )}
        </p>
        <input
          autoComplete="off"
          spellCheck={false}
          type="file"
          disabled={busy}
          accept="image/png,image/jpeg,application/pdf"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            W(true);
            E(false);
            load("");
            try {
              load(await extract(file));
            } catch {
              E(true);
            } finally {
              W(false);
            }
          }}
        />
        <button
          className="chip"
          disabled={busy}
          onClick={() => load("Name: DEMO TEST")}
        >
          {t("Example|उदाहरण|उदाहरण|ઉદાહરણ")}
        </button>
        {busy
          ? "…"
          : raw && (
              <textarea
                spellCheck={false}
                aria-label="OCR"
                readOnly
                value={raw}
              />
            )}
        {err && (
          <p role="alert">
            {t(
              "Could not read. Enter manually.|पढ़ नहीं सके। स्वयं भरें।|वाचता आले नाही. स्वतः भरा.|વાંચી શકાયું નથી. જાતે ભરો.",
            )}
          </p>
        )}
        {[first, last, dob].map((v, i) => (
          <label key={i}>
            {t(
              [
                "First name|पहला नाम|नाव|નામ",
                "Surname|उपनाम|आडनाव|અટક",
                "Birth date • age check only|जन्मतिथि • आयु जाँच|जन्मतारीख • वय तपासणी|જન્મ તારીખ • ઉંમર તપાસ",
              ][i],
            )}
            <input
              autoComplete="off"
              spellCheck={false}
              value={v}
              type={i === 2 ? "date" : "text"}
              onChange={(e) => {
                O(false);
                [A, B, C][i](e.target.value.toUpperCase());
              }}
            />
          </label>
        ))}
        {conflict && (
          <strong role="alert">
            {t("Age mismatch|आयु मेल नहीं खाती|वय जुळत नाही|ઉંમર મેળ ખાતી નથી")} ·{" "}
            {years} / {age}
          </strong>
        )}
        <label>
          <input
            autoComplete="off"
            spellCheck={false}
            type="checkbox"
            checked={ok}
            onChange={(e) => O(e.target.checked)}
          />{" "}
          {t(
            "I confirm both names • A–Z, 19 max|दोनों नाम सही हैं • A–Z, अधिकतम 19|दोन्ही नावे योग्य • A–Z, 19|બંને નામ સાચા છે • A–Z, 19",
          )}
        </label>
        <button
          className="primary"
          disabled={
            busy ||
            !ready ||
            conflict ||
            !ok ||
            ![first, last].every((n) => /^[A-Z][A-Z ]{0,18}$/.test(n))
          }
          onClick={() => form(first, last).catch(() => E(true))}
        >
          {t(
            "Download draft • two fields|दो फ़ील्ड का प्रारूप डाउनलोड करें|दोन नोंदींचा मसुदा डाउनलोड करा|બે વિગતોનો ડ્રાફ્ટ ડાઉનલોડ કરો",
          )}
        </button>
      </section>
      <p>
        {t(
          "Review identity, address, family, bank proof and deprivation declaration with the distributor.|वितरक से पहचान, पता, परिवार, बैंक और वंचना घोषणा की जाँच कराएँ।|वितरकाकडे ओळख, पत्ता, कुटुंब, बँक व वंचितता घोषणा तपासा.|વિતરક પાસે ઓળખ, સરનામું, પરિવાર, બેંક અને વંચિતતા ઘોષણા તપાસો.",
        )}
      </p>
      <Checklist t={t} />
      <a href={portals[0]} target="_blank" rel="noreferrer">
        pmuy.gov.in ↗
      </a>
    </>
  );
}
