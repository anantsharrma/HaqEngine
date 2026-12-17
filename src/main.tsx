import { Account, Tracking } from "./features/Account";
import { Staff } from "./features/Staff";
import { Interview } from "./features/Interview";
import { screen, questions } from "./services/catalog";
import { api } from "./services/api";
const worker = import.meta.env.MODE === "worker";
import React, { useState as state } from "react";
import { createRoot } from "react-dom/client";
import {
  Mic,
  Volume2,
  ArrowRight,
  Check,
  ShieldCheck,
  Bell,
  Flame,
  Sun,
  Globe2,
  House,
  Files,
  RotateCcw,
  ExternalLink,
  ChevronRight,
} from "lucide-react";
import {
  assess,
  dates,
  labels,
  langs,
  names,
  portals,
  sample,
  schemes,
  sources,
  translate,
  type Facts,
} from "./rules";
import { listen, parse, speak, answer } from "./voice";
import Vault from "./Vault";
import Docs from "./Docs";
import Alerts from "./Alerts";
import "./style.css";
const tabs = [
  "Discover|खोजें|शोधा|શોધો",
  "Documents|दस्तावेज़|कागदपत्रे|દસ્તાવેજો",
  "Alerts|सूचनाएँ|सूचना|સૂચનાઓ",
];
const statuses: Record<string, string> = {
  missing:
    "More details needed|और जानकारी चाहिए|अधिक माहिती हवी|વધુ માહિતી જોઈએ",
  excluded: "Exclusion found|अपात्रता की शर्त|अपात्रतेची अट|બાકાત રાખવાની શરત",
  possible: "Potential match|संभावित पात्रता|संभाव्य पात्रता|સંભવિત પાત્રતા",
  review: "Manual review|मानव समीक्षा|प्रत्यक्ष तपासणी|મેન્યુઅલ તપાસ",
};
function App({ user, update }: { user: any; update: (x: any) => void }) {
  const [l, L] = state(Number(localStorage.lang) || 0),
    t = translate(l),
    [tab, T] = state(location.hash === "#alerts" ? 2 : 0),
    [id, I] = state(-1),
    [f, F] = state<Facts>(user?.profile?.facts || {}),
    [version, V] = state(2),
    [text, S] = state(""),
    [draft, D] = state<Facts | null>(null),
    [rec, R] = state<any>(),
    [session, reset] = state(0);
  React.useEffect(
    () => () => {
      if (rec) {
        rec.onresult = rec.onerror = null;
        rec.abort();
      }
    },
    [rec],
  );
  const err = () => {
    R(null);
    alert(
      t(
        "Voice unavailable. Use text.|आवाज़ उपलब्ध नहीं, लिखें।|आवाज उपलब्ध नाही. लिहा.|અવાજ ઉપલબ્ધ નથી. લખો.",
      ),
    );
  };
  function go(n: number, i = -1) {
    rec?.abort();
    R(null);
    window.speechSynthesis?.cancel();
    T(n);
    I(i);
    window.scrollTo(0, 0);
  }
  const a = assess(f, id, version),
    yes = t("Yes|हाँ|होय|હા"),
    no = t("No|नहीं|नाही|ના");
  const prompt = t(
    "Tell me about yourself|अपने बारे में बताइए|तुमच्याबद्दल सांगा|તમારા વિશે કહો",
  );
  function mic() {
    if (rec) {
      rec.stop();
      R(null);
      return;
    }
    if (
      !confirm(
        t(
          "Use on-device dictation? If unavailable, type fictional answers.|डिवाइस पर बोलें? सुविधा न हो तो काल्पनिक उत्तर लिखें।|डिव्हाइसवर बोला. सुविधा नसल्यास काल्पनिक उत्तरे लिहा.|ઉપકરણ પર બોલો. સુવિધા ન હોય તો કાલ્પનિક જવાબ લખો.",
        ),
      )
    )
      return;
    const r = listen(
      langs[l],
      (s) => {
        if (id >= 0 && a.missing.length) {
          const { key, rule } = a.missing[0];
          const n = answer(s, ["Y", "N", "?"].includes(rule));
          if (n === undefined) {
            err();
            return;
          }
          const display = ["Y", "N", "?"].includes(rule)
            ? n === "1"
              ? yes
              : no
            : n;
          if (confirm(t(labels[key]) + " → " + display + " ?"))
            F({ ...f, [key]: n });
          return;
        }
        S(s);
        D(parse(s));
      },
      err,
    );
    if (r) {
      r.onend = () => R(null);
      R(r);
    }
  }
  return (
    <>
      <header>
        <div className="wrap bar">
          <button className="brand" onClick={() => go(0)}>
            <img src="/mark.svg" width="38" />
            HaqEngine
          </button>
          <nav>
            {[House, Files, Bell].map((Icon, i) => (
              <button
                key={i}
                className={i === tab ? "selected" : ""}
                onClick={() => go(i)}
              >
                <Icon size={18} />
                {t(tabs[i])}
              </button>
            ))}
          </nav>
          <label className="lang">
            <Globe2 size={18} />
            <select
              aria-label="Language"
              value={l}
              onChange={(e) => {
                localStorage.lang = e.target.value;
                L(+e.target.value);
                document.documentElement.lang = langs[+e.target.value];
              }}
            >
              {names.map((n, i) => (
                <option key={n} value={i}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>
      <main className="wrap">
        {worker && (
          <div className="row member">
            <small>
              {user.guest
                ? "GUEST"
                : user.ai
                  ? "GEMINI · OPT IN"
                  : "GUIDED MODE"}
            </small>
            <button
              onClick={async () => {
                try {
                  if (user.token) await api("logout", {}, user.token);
                } finally {
                  location.replace("/");
                }
              }}
            >
              {t("Sign out|बाहर जाएँ|बाहेर पडा|સાઇન આઉટ")}
            </button>
          </div>
        )}
        <div className="row intro">
          <small>
            EN2–53 /{" "}
            {t(
              "Demo · Fictional data only · Clears after 5 min idle|डेमो · काल्पनिक डेटा|प्रात्यक्षिक · काल्पनिक माहिती|ડેમો · કાલ્પનિક માહિતી",
            )}
          </small>
          <button
            onClick={() => {
              F({});
              S("");
              D(null);
              V(2);
              reset(session + 1);
              go(0);
            }}
          >
            <RotateCcw size={15} />
            {t("Clear session|सत्र मिटाएँ|सत्र साफ करा|સત્ર સાફ કરો")}
          </button>
        </div>
        {tab === 0 && id < 0 && (
          <>
            {worker ? (
              <Interview key={session} user={user} f={f} save={F} l={l} />
            ) : (
              <>
                <section className="hero">
                  <div>
                    <small>
                      ✳　
                      {t(
                        "WELFARE ASSISTANT|योजना सहायक|योजना सहाय्यक|યોજના સહાયક",
                      )}
                    </small>
                    <h1>
                      {t(
                        "Find benefits you may qualify for.|आपके लिए कौन सी योजनाएँ हैं?|तुमच्यासाठी कोणत्या योजना आहेत?|તમારા માટે કઈ યોજનાઓ છે?",
                      )}
                    </h1>
                    <p>
                      {t(
                        "Speak in your language or choose a scheme below.|अपनी भाषा में बोलें या नीचे योजना चुनें।|तुमच्या भाषेत बोला किंवा योजना निवडा.|તમારી ભાષામાં બોલો અથવા યોજના પસંદ કરો.",
                      )}
                    </p>
                    <button className="lime" onClick={mic}>
                      <Mic />
                      {rec ? t("Stop|रोकें|थांबा|બંધ") : prompt}
                    </button>
                  </div>
                </section>
                <section className="panel">
                  <div className="line">
                    <input
                      autoComplete="off"
                      spellCheck={false}
                      aria-label={prompt}
                      value={text}
                      onChange={(e) => {
                        S(e.target.value);
                        D(null);
                      }}
                      placeholder={t(
                        "Try “I am 65 years old, pension 2000”|मेरी उम्र 65 साल है, पेंशन 2000|माझे वय 65 वर्षे, पेन्शन 2000|મારી ઉંમર 65 વર્ષ, પેન્શન 2000",
                      )}
                    />
                    <button className="primary" onClick={() => D(parse(text))}>
                      {t("Review|जाँचें|तपासा|તપાસો")} <ArrowRight size={17} />
                    </button>
                  </div>
                  {draft &&
                    (Object.keys(draft).length ? (
                      <>
                        <p>
                          {t(
                            "Check before saving|सहेजने से पहले जाँचें|जतन करण्यापूर्वी तपासा|સાચવતા પહેલાં તપાસો",
                          )}
                        </p>
                        {Object.entries(draft).map(([k, v]) => (
                          <label key={k}>
                            {t(labels[k as keyof typeof labels])}
                            <input
                              autoComplete="off"
                              spellCheck={false}
                              value={v}
                              onChange={(e) =>
                                D({ ...draft, [k]: e.target.value })
                              }
                            />
                          </label>
                        ))}
                        <button
                          className="primary"
                          onClick={() => {
                            F({ ...f, ...draft });
                            D(null);
                            S("");
                          }}
                        >
                          {t("Confirm|पुष्टि करें|पुष्टी करा|પુષ્ટિ કરો")}
                        </button>
                      </>
                    ) : (
                      <p>
                        {t(
                          "Choose a scheme to answer directly.|योजना चुनकर सीधे उत्तर दें।|योजना निवडून उत्तर द्या.|યોજના પસંદ કરી જવાબ આપો.",
                        )}
                      </p>
                    ))}
                </section>
              </>
            )}
            <h2>{t("Explore schemes|योजनाएँ देखें|योजना पाहा|યોજનાઓ જુઓ")}</h2>
            <div className="grid">
              {[Flame, Sun].map((Icon, i) => (
                <button className="card" key={i} onClick={() => go(0, i)}>
                  <span className={"icon c" + i}>
                    <Icon />
                  </span>
                  <div>
                    <small>
                      {t(
                        i
                          ? "State • Haryana|राज्य • हरियाणा|राज्य • हरियाणा|રાજ્ય • હરિયાણા"
                          : "Central • India|केंद्र • भारत|केंद्र • भारत|કેન્દ્ર • ભારત",
                      )}
                    </small>
                    <h3>{t(schemes[i])}</h3>
                    <span>{t(statuses[assess(f, i, version).status])}</span>
                  </div>
                  <ChevronRight />
                </button>
              ))}
            </div>
            {worker && (
              <>
                <p>
                  {t(
                    "Preliminary checks only. For insurance, confirm enrolment and premium terms with your bank or post office.|प्रारंभिक जाँच। बीमा की शर्तें बैंक या डाकघर से पूछें।|प्राथमिक तपासणी. विम्याच्या अटी बँक किंवा पोस्टात तपासा.|પ્રાથમિક તપાસ. વીમાની શરતો બેંક કે પોસ્ટમાં તપાસો.",
                  )}
                </p>
                <div className="grid more">
                  {screen(f, user.extras)
                    .slice(2)
                    .map((row: any) => (
                      <details className="panel" key={row.url}>
                        <summary>
                          {t(row.title)} · {t(statuses[row.status])}
                        </summary>
                        {Object.entries(row.rules).map(([k, b]: any) => (
                          <p key={k}>
                            {t(questions[k as keyof typeof questions])} ·{" "}
                            {b[0] === b[1] ? (b[0] ? yes : no) : b.join("–")} ·{" "}
                            {f[k] === undefined
                              ? "?"
                              : +f[k] >= b[0] && +f[k] <= b[1]
                                ? "✓"
                                : "×"}
                          </p>
                        ))}
                        <a href={row.url} target="_blank" rel="noreferrer">
                          {t(
                            "Official forms & instructions|आधिकारिक फॉर्म|अधिकृत अर्ज|સત્તાવાર ફોર્મ",
                          )}{" "}
                          ↗
                        </a>
                      </details>
                    ))}
                </div>
                {user.token && (
                  <Tracking user={user} f={f} update={update} t={t} />
                )}
              </>
            )}
            {(!worker || user.guest) && (
              <Vault key={session} t={t} facts={f} restore={F} />
            )}
          </>
        )}
        {tab === 0 && id >= 0 && (
          <>
            <button onClick={() => go(0)}>← {t(tabs[0])}</button>
            <h1>{t(schemes[id])}</h1>
            <div className="row">
              <button
                className="chip"
                onClick={() => F(worker ? { ...f, ...sample(id) } : sample(id))}
              >
                {t("Load fictional example|उदाहरण भरें|उदाहरण भरा|ઉદાહરણ ભરો")}
              </button>
              {id === 1 && (
                <label>
                  {t("Policy replay|नीति इतिहास|नियम इतिहास|નિયમ ઇતિહાસ")}{" "}
                  <select value={version} onChange={(e) => V(+e.target.value)}>
                    {dates.map((d, i) => (
                      <option key={d} value={i}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <section className="panel summary">
              <div className="row">
                <h2>
                  {t(statuses[a.status])}{" "}
                  {a.amount > 0 ? " · ₹" + a.amount + "/mo" : ""}
                </h2>
                <button
                  aria-label="Read"
                  onClick={() =>
                    speak(
                      t(statuses[a.status]) +
                        " " +
                        (a.missing.length ? t(labels[a.missing[0].key]) : ""),
                      langs[l],
                    ) || err()
                  }
                >
                  <Volume2 />
                </button>
              </div>
              {a.status === "missing" && (
                <button className="primary" onClick={mic}>
                  <Mic />
                  {rec
                    ? t("Stop|रोकें|थांबा|બંધ")
                    : t(
                        "Answer by voice|बोलकर जवाब दें|बोलून उत्तर द्या|બોલીને જવાબ આપો",
                      )}
                </button>
              )}
              {a.missing.length > 0 && (
                <button
                  onClick={() =>
                    document.getElementById(a.missing[0].key)?.focus()
                  }
                >
                  {t("Next|अगला|पुढे|આગળ")} → {t(labels[a.missing[0].key])}
                </button>
              )}
              <p>
                {t(
                  "Screening only. Confirm with the department.|प्रारंभिक जाँच। विभाग से पुष्टि करें।|प्राथमिक तपासणी. विभागाकडे पुष्टी करा.|પ્રાથમિક તપાસ. વિભાગમાં ખાતરી કરો.",
                )}
              </p>
              {(id ? sources.slice(1) : sources.slice(0, 1)).map((url, i) => (
                <a href={url} key={url} target="_blank" rel="noreferrer">
                  {id ? ["05.04.2023", "08.07.2024"][i] : "PMUY §1–13"} ↗{" "}
                </a>
              ))}
            </section>
            <section className="panel">
              {a.rows.map(({ key, pass, rule, ref }) => {
                const b = ["Y", "N", "?"].includes(rule),
                  props = {
                    id: key,
                    value: f[key] ?? "",
                    onChange: (
                      e: React.ChangeEvent<
                        HTMLInputElement | HTMLSelectElement
                      >,
                    ) => F({ ...f, [key]: e.target.value }),
                  };
                return (
                  <div className="field" key={key}>
                    <b
                      style={{ color: pass === false ? "#b53d26" : "#186752" }}
                    >
                      {pass === null ? "·" : pass ? "✓" : "×"}
                    </b>
                    <label htmlFor={key}>
                      {t(labels[key])}
                      <small>
                        {ref} {rule === "Y" ? yes : rule === "N" ? no : rule}
                      </small>
                    </label>
                    <button
                      aria-label="Speak"
                      onClick={() => speak(t(labels[key]), langs[l]) || err()}
                    >
                      <Volume2 size={17} />
                    </button>
                    {b ? (
                      <select {...props}>
                        <option value="">—</option>
                        <option value="1">{yes}</option>
                        <option value="0">{no}</option>
                      </select>
                    ) : (
                      <input
                        autoComplete="off"
                        spellCheck={false}
                        {...props}
                        inputMode="decimal"
                        placeholder="—"
                      />
                    )}
                  </div>
                );
              })}
            </section>
            <div className="row">
              {!id && (
                <button className="primary" onClick={() => go(1)}>
                  {t(tabs[1])}
                  <ArrowRight />
                </button>
              )}
              <a href={portals[id]} target="_blank" rel="noreferrer">
                {new URL(portals[id]).host} <ExternalLink size={14} />
              </a>
            </div>
          </>
        )}
        {tab === 1 && (
          <Docs
            key={session}
            t={t}
            age={f.age}
            ready={assess(f, 0).status === "possible"}
            back={() => go(0, 0)}
          />
        )}
        {tab === 2 &&
          (worker ? (
            user.token ? (
              <Tracking user={user} f={f} update={update} t={t} />
            ) : (
              <p>
                {t(
                  "Sign in to monitor saved answers.|साइन इन करें।|प्रवेश करा.|સાઇન ઇન કરો.",
                )}
              </p>
            )
          ) : (
            <Alerts t={t} />
          ))}
        <footer>
          <ShieldCheck size={17} />
          {t(
            "Documents stay on this device. No government affiliation.|दस्तावेज़ इसी डिवाइस पर रहते हैं। स्वतंत्र सेवा।|दस्तऐवज या उपकरणावरच राहतात. स्वतंत्र सेवा.|દસ્તાવેજ આ ઉપકરણ પર રહે છે. સ્વતંત્ર સેવા.",
          )}
        </footer>
      </main>
    </>
  );
}
document.documentElement.lang = langs[Number(localStorage.lang) || 0];
function Start() {
  const [user, update] = state<any>(null);
  if (worker && location.hash === "#staff") return <Staff />;
  if (worker && !user) return <Account onLogin={update} />;
  return <App user={user} update={update} />;
}
function Session() {
  const [epoch, restart] = state(0);
  React.useEffect(() => {
    let timer: number;
    const clear = () => {
      window.speechSynthesis?.cancel();
      restart((n) => n + 1);
    };
    const arm = () => {
      clearTimeout(timer);
      timer = window.setTimeout(clear, 300000);
    };
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) clear();
    };
    window.addEventListener("pageshow", restore);
    const events = ["pointerdown", "keydown", "input", "scroll"];
    events.forEach((e) => window.addEventListener(e, arm));
    arm();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, arm));
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  return <Start key={epoch} />;
}
createRoot(document.getElementById("root")!).render(<Session />);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
