import { BusOrders } from "./JaipurBus";
import { jaipurUrl } from "../services/catalog";
import { SchemeCheck, SourceCheck } from "./SchemeCheck";
import { Coverage } from "./Coverage";
import React, { useState } from "react";
import {
  Flame,
  Landmark,
  ShieldCheck,
  HeartPulse,
  ArrowUpRight,
  Search,
  ChevronRight,
} from "lucide-react";
import {
  assessment,
  resolved,
  questions,
  valid,
  type Extra,
} from "../services/catalog";
import { type Facts, translate } from "../rules";
export function Schemes({
  f,
  l,
  extras,
  open,
  change,
  documents,

  statuses,
}: {
  f: Facts;
  l: number;
  extras: Extra[];
  open: (i: number) => void;
  change: (v: Facts) => void;
  documents?: () => void;

  statuses: Record<string, string>;
}) {
  const t = translate(l),
    [query, Q] = useState("");
  const [selected, select] = useState("");
  const { matches, suggestions } = assessment(f, extras);
  const answers = resolved(f);
  const results = [...matches, ...suggestions].filter((row) =>
    t(row.title).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <section className="directory">
      <h1>{t("Schemes|योजनाएँ|योजना|યોજનાઓ")}</h1>
      {f._state === "Maharashtra" &&
        /^(pune|पुणे|पुणे जिल्हा|પુણે)$/i.test(f._district?.trim() || "") && (
          <a
            href="https://pune.gov.in/en/schemes/"
            target="_blank"
            rel="noreferrer"
          >
            {t(
              "Browse Pune district schemes|पुणे जिला योजनाएँ|पुणे जिल्हा योजना|પુણે જિલ્લા યોજનાઓ",
            )}{" "}
            ↗
          </a>
        )}
      <Coverage matches={results} l={l} />
      <div className="tools">
        <label>
          <Search size={18} />
          <input
            type="search"
            aria-label="Search"
            value={query}
            onChange={(e) => Q(e.target.value)}
            placeholder={t("Search schemes|योजनाएँ खोजें|योजना शोधा|યોજના શોધો")}
          />
        </label>
      </div>
      <div className="listing">
        {results.map((r: any) => {
          const Icon =
            [Flame, Landmark, ShieldCheck, HeartPulse][r.i] || Landmark;
          const item = (
            <>
              <span className="tile">
                <Icon size={21} />
              </span>
              <strong>{t(r.title)}</strong>
              <span className={"badge " + r.status}>
                {t(statuses[r.status])}
              </span>
              <ChevronRight size={17} />
            </>
          );
          if (r.status !== "possible")
            return (
              <details
                key={r.url}
                name="scheme"
                onToggle={(e) => {
                  if (e.currentTarget.open) select(r.url);
                  else if (selected === r.url) select("");
                }}
              >
                <summary className="result">{item}</summary>
                {selected === r.url && (
                  <SchemeCheck
                    f={f}
                    url={r.url}
                    l={l}
                    extras={extras}
                    change={change}
                  />
                )}
              </details>
            );
          return r.i < 2 ? (
            <button
              key={r.url}
              className="card result"
              onClick={() => open(r.i)}
            >
              {item}
            </button>
          ) : (
            <details
              key={r.url}
              name="scheme"
              onToggle={(e) => {
                if (e.currentTarget.open) select(r.url);
                else if (selected === r.url) select("");
              }}
            >
              <summary className="result">{item}</summary>
              <div className="criteria">
                {r.url === jaipurUrl && <BusOrders t={t} />}
                {documents && (
                  <button className="primary" onClick={documents}>
                    {t("Check documents|दस्तावेज़ जाँचें|कागदपत्रे तपासा|દસ્તાવેજ તપાસો")}
                  </button>
                )}
                {r.i === 10 && (
                  <p>
                    {t(
                      "Indicative benefit · ₹6,000 per eligible family per year, paid in three instalments. Count once per household.|अनुमान · ₹6,000 प्रति पात्र परिवार प्रति वर्ष|अंदाज · ₹6,000 प्रति पात्र कुटुंब दरवर्षी|અંદાજ · ₹6,000 પ્રતિ પાત્ર પરિવાર દર વર્ષે",
                    )}
                  </p>
                )}
                {r.i === 11 && (
                  <p>
                    {t(
                      "Indicative benefit · ₹1,500 per eligible month, up to ₹18,000 for 12 months. Confirm current rate and other benefits.|अनुमान · ₹1,500 प्रति पात्र महीना|अंदाज · ₹1,500 प्रति पात्र महिना|અંદાજ · ₹1,500 પ્રતિ પાત્ર મહિનો",
                    )}
                  </p>
                )}
                {selected === r.url && <SourceCheck url={r.url} l={l} />}
                {Object.entries(r.rules).map(([k, b]: any) => (
                  <div key={k}>
                    {t(questions[k as keyof typeof questions])}
                    <b>
                      {b[0] === b[1]
                        ? b[0]
                          ? t("Yes|हाँ|होय|હા")
                          : t("No|नहीं|नाही|ના")
                        : b.join("–")}
                      　
                      {!valid(k, answers[k])
                        ? "—"
                        : +answers[k] >= b[0] && +answers[k] <= b[1]
                          ? "✓"
                          : "×"}
                    </b>
                  </div>
                ))}
                <a href={r.url} target="_blank" rel="noreferrer">
                  {t(
                    "Official forms and instructions|आधिकारिक फॉर्म|अधिकृत अर्ज|સત્તાવાર ફોર્મ",
                  )}{" "}
                  <ArrowUpRight size={16} />
                </a>
              </div>
            </details>
          );
        })}
        {!results.length && (
          <p>
            {t(
              "No matches found. Check your answers or search term.|कोई योजना नहीं मिली।|योजना आढळली नाही.|યોજના મળી નથી.",
            )}
          </p>
        )}
      </div>
      <p className="hint">
        {t(
          "These are preliminary checks. Confirm eligibility with the department or insurer.|प्रारंभिक जाँच। विभाग या बीमाकर्ता से पुष्टि करें।|प्राथमिक तपासणी. विभागाशी खात्री करा.|પ્રાથમિક તપાસ. વિભાગમાં ખાતરી કરો.",
        )}
      </p>
    </section>
  );
}
