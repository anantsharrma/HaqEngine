import { digits } from "../services/vernacular";
import React, { useEffect, useState } from "react";
import { api } from "../services/api";
import {
  jaipurUrl,
  assessment,
  numeric,
  valid,
  type Extra,
} from "../services/catalog";
import { questionText } from "../services/prompts";
import { translate, type Facts } from "../rules";
import { Narrator } from "./Narrator";

export function SourceCheck({ url, l }: { url: string; l: number }) {
  const [status, set] = useState<"checking" | "pending" | "clear">("checking"),
    t = translate(l);
  useEffect(() => {
    let active = true;
    api("verify-scheme", { url })
      .then((x) => {
        if (active) set(x.clear ? "clear" : "pending");
      })
      .catch(() => {
        if (active) set("pending");
      });
    return () => {
      active = false;
    };
  }, [url]);
  return (
    <p role="status">
      {status === "checking"
        ? t(
            "Checking official sources…|आधिकारिक स्रोत जाँच रहे हैं…|स्रोत तपासत आहोत…|સ્રોત તપાસીએ છીએ…",
          )
        : status === "pending"
          ? t(
              "Source unavailable, outdated or changed. Check the latest rules with the department before applying.|स्रोत बदला या उपलब्ध नहीं है। विभाग से पुष्टि करें।|विभागाकडे अद्ययावत नियम तपासा.|વિભાગ સાથે નિયમો ચકાસો.",
            )
          : t(
              "Tracked sources checked. Verify deadlines, documents and local requirements with the department.|स्रोत जाँचे। अंतिम तिथि और दस्तावेज़ विभाग से जाँचें।|मुदत आणि कागदपत्रे तपासा.|સમયમર્યાદા અને દસ્તાવેજો તપાસો.",
            )}
    </p>
  );
}
export function SchemeCheck({
  f,
  url,
  l,
  extras,
  change,
}: {
  f: Facts;
  url: string;
  l: number;
  extras: Extra[];
  change: (v: Facts) => void;
}) {
  const [values, edit] = useState<Facts>({}),
    t = translate(l);
  const target = { ...f, ...values, _focus: url };
  const { needed } = assessment({ ...f, _focus: url }, extras);
  const next = assessment(target, extras);
  const fields = [...new Set([...needed, ...next.needed])];
  const excluded = !next.matches.length && !next.suggestions.length;
  const ready = excluded || fields.every((k) => valid(k, values[k]));
  return (
    <div className="schemeCheck">
      {url === jaipurUrl && <SourceCheck url={url} l={l} />}
      {(fields.includes("kisanClear") || fields.includes("ladkiClear")) && (
        <a
          href={
            fields.includes("kisanClear")
              ? "https://www.pmkisan.gov.in/Documents/RevisedPM-KISANOperationalGuidelines%28English%29.pdf"
              : "https://ladakibahin.maharashtra.gov.in/LABHARTHI.pdf"
          }
          target="_blank"
          rel="noreferrer"
        >
          {t(
            "Review official exclusions before answering (PDF)|पहले अपात्रता की शर्तें पढ़ें (PDF)|आधी अपात्रता तपासा (PDF)|પહેલા ગેરલાયકાત તપાસો (PDF)",
          )}{" "}
          ↗
        </a>
      )}
      {fields.map((k) => (
        <div key={k}>
          <label>
            {questionText(k, l)}
            {numeric.includes(k) ? (
              <input
                inputMode="decimal"
                value={values[k] || ""}
                onChange={(e) =>
                  edit({ ...values, [k]: digits(e.target.value) })
                }
              />
            ) : (
              <select
                value={values[k] ?? ""}
                onChange={(e) => edit({ ...values, [k]: e.target.value })}
              >
                <option value="">{t("Choose|चुनें|निवडा|પસંદ કરો")}</option>
                <option value="1">{t("Yes|हाँ|होय|હા")}</option>
                <option value="0">{t("No|नहीं|नाही|ના")}</option>
              </select>
            )}
          </label>
          <Narrator field={k} l={l} compact />
        </div>
      ))}
      {excluded && (
        <p role="status">
          {t(
            "These answers rule out this scheme. Update to remove it.|उत्तर के अनुसार यह योजना लागू नहीं है।|योजना लागू नाही.|યોજના લાગુ પડતી નથી.",
          )}
        </p>
      )}
      {url !== jaipurUrl && ready && !excluded && (
        <SourceCheck url={url} l={l} />
      )}
      {needed.length > 0 && (
        <button
          className="primary"
          disabled={!ready}
          onClick={() =>
            change({
              ...f,
              ...Object.fromEntries(
                Object.entries(values).filter(([k, v]) => valid(k, v)),
              ),
            })
          }
        >
          {t("Update answers|उत्तर अपडेट करें|उत्तरे बदला|જવાબ સુધારો")}
        </button>
      )}
      {ready && next.manual && (
        <p>
          {t(
            "Department review required|विभाग से पुष्टि करें|विभागाशी संपर्क करा|વિભાગની સમીક્ષા જરૂરી",
          )}
        </p>
      )}
      <p>
        <a href={url} target="_blank" rel="noreferrer">
          {t("Official requirements|आधिकारिक नियम|अधिकृत नियम|સત્તાવાર નિયમો")} ↗
        </a>
      </p>
    </div>
  );
}
