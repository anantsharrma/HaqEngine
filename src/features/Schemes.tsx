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
import { screen, questions, valid, type Extra } from "../services/catalog";
import { type Facts, translate } from "../rules";
export function Schemes({
  f,
  l,
  extras,
  open,
  matchesOnly,
  statuses,
}: {
  f: Facts;
  l: number;
  extras: Extra[];
  open: (i: number) => void;
  matchesOnly: boolean;
  statuses: Record<string, string>;
}) {
  const t = translate(l),
    [query, Q] = useState(""),
    [filter, set] = useState(matchesOnly ? "possible" : "all");
  const rows = screen(f, extras).map((r, i) => ({ ...r, i })),
    results = rows.filter(
      (r) =>
        (filter === "all" || r.status === filter) &&
        r.title.toLowerCase().includes(query.trim().toLowerCase()),
    );
  const names = [
    "All schemes|सभी योजनाएँ|सर्व योजना|બધી યોજનાઓ",
    "Potential matches|संभावित योजनाएँ|संभाव्य योजना|સંભવિત યોજનાઓ",
    "More details needed|अधिक जानकारी|अधिक माहिती|વધુ માહિતી",
  ];
  return (
    <section className="directory">
      <h1>{t("Schemes|योजनाएँ|योजना|યોજનાઓ")}</h1>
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
        <select
          aria-label="Filter"
          value={filter}
          onChange={(e) => set(e.target.value)}
        >
          {["all", "possible", "missing", "excluded", "review"].map((v, i) => (
            <option key={v} value={v}>
              {t(names[i] || statuses[v])}
            </option>
          ))}
        </select>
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
          return r.i < 2 ? (
            <button
              key={r.url}
              className="card result"
              onClick={() => open(r.i)}
            >
              {item}
            </button>
          ) : (
            <details key={r.url}>
              <summary className="result">{item}</summary>
              <div className="criteria">
                {Object.entries(r.rules).map(([k, b]: any) => (
                  <div key={k}>
                    {t(questions[k as keyof typeof questions])}
                    <b>
                      {b[0] === b[1]
                        ? b[0]
                          ? t("Yes|हाँ|होय|હા")
                          : t("No|नहीं|नाही|ના")
                        : b.join("–")}
                      　
                      {!valid(k, f[k])
                        ? "—"
                        : +f[k] >= b[0] && +f[k] <= b[1]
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
              "No schemes found. Try a different filter.|कोई योजना नहीं मिली।|योजना आढळली नाही.|યોજના મળી નથી.",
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
