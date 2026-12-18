import { ReadingTools } from "./features/ReadingTools";
import { people, notices } from "./services/family";
import { SourceCheck } from "./features/SchemeCheck";
import { resolved } from "./services/catalog";
import { Narrator, silence } from "./features/Narrator";
import { clearSession, TOKEN_KEY } from "./features/Account";
import { Help } from "./features/Help";
import { CloudMic } from "./features/CloudMic";
import { Schemes } from "./features/Schemes";
import {
  UserRound,
  ListChecks,
  Layers,
  LogOut,
  ChevronDown,
} from "lucide-react";
import { Documents } from "./features/Documents";
import { Tracking } from "./features/Tracking";
import { Account } from "./features/Account";
import { Staff } from "./features/Staff";
import { Interview, type Conversation } from "./features/Interview";
import { assessment } from "./services/catalog";
import { api } from "./services/api";
const worker = import.meta.env.MODE === "worker";
import React, { useState as state } from "react";
import { createRoot } from "react-dom/client";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { installErrorReporting } from "./services/report";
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
  Users,
  UserPlus,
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
import "./product.css";
import "./reading.css";
const tabs = [
  "Eligibility|खोजें|शोधा|શોધો",
  "Documents|दस्तावेज़|कागदपत्रे|દસ્તાવેજો",
  "Alerts|सूचनाएँ|सूचना|સૂચનાઓ",
  "Schemes|योजनाएँ|योजना|યોજનાઓ",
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
    [skip, K] = state<string[]>([]),
    [tab, T] = state(location.hash === "#alerts" ? 2 : 0),
    [id, I] = state(-1),
    [f, F] = state<Facts>(user?.profile?.facts || {}),
    [chat, setChat] = state<Conversation>({}),
    [pending, stage] = state<Facts | null>(null),
    [version, V] = state(2),
    [text, S] = state(""),
    [draft, D] = state<Facts | null>(null),
    [rec, R] = state<any>(),
    [session, reset] = state(0);
  const { matches, complete } = assessment(f, user?.extras);
  const [member, choose] = state("self");
  const active =
    member === "self" ? user?.profile : user?.profile?.members?.[member];
  const unread = notices(user?.profile).filter(
    (item) => item.at > (user?.seen || 0),
  ).length;
  const changed =
    !!active?.facts && JSON.stringify(f) !== JSON.stringify(active.facts);
  const [syncError, setSyncError] = state("");
  const [saving, setSaving] = state(false);
  async function sync() {
    setSaving(true);
    setSyncError("");
    try {
      const data = await api("save", { facts: f, member }, user.token);
      update((prev: any) =>
        prev?.token === user.token ? { ...prev, ...data, profile: data } : prev,
      );
      if (id >= 0) go(3);
    } catch (e) {
      setSyncError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  React.useEffect(() => {
    if (tab !== 2 || !unread || !user?.token) return;
    const seen = user.checked;
    api("seen", { seen }, user.token)
      .then(() =>
        update((prev: any) =>
          prev?.token === user.token ? { ...prev, seen } : prev,
        ),
      )
      .catch(() => {});
  }, [tab, unread, user?.checked]);
  React.useEffect(() => {
    if (!user?.token || !user.checked) return;
    let cancelled = false;
    async function refresh() {
      if (document.hidden) return;
      try {
        const result = await api(
          "updates",
          { checked: user.checked },
          user.token,
        );
        if (!cancelled && result.changed)
          update((prev: any) =>
            prev?.token === user.token && prev.checked < result.checked
              ? { ...prev, ...result }
              : prev,
          );
      } catch {
        /* Offline sessions keep the last confirmed results. */
      }
    }
    const interval = window.setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user?.token, user?.checked]);
  const menu = React.useRef<HTMLDetailsElement>(null);
  React.useEffect(() => {
    function outside(e: Event) {
      if (menu.current && !menu.current.contains(e.target as Node))
        menu.current.open = false;
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape" && menu.current) menu.current.open = false;
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, []);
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
    if (menu.current) menu.current.open = false;
    if (i >= 0) V(2);
    T(n);
    I(i);
    window.scrollTo(0, 0);
    requestAnimationFrame(() =>
      document.getElementById("content")?.focus({ preventScroll: true }),
    );
  }
  const a = assess(worker ? resolved(f) : f, id, version),
    yes = t("Yes|हाँ|होय|હા"),
    no = t("No|नहीं|नाही|ના");
  const prompt = t(
    "Tell me about yourself|अपने बारे में बताइए|तुमच्याबद्दल सांगा|તમારા વિશે કહો",
  );
  const acceptSpeech = (s: string) => {
    if (id >= 0 && a.missing.length) {
      const { key, rule } = a.missing[0];
      const n = answer(s, ["Y", "N", "?"].includes(rule));
      if (n === undefined) {
        err();
        return;
      }
      if (worker) {
        stage({ ...f, [key]: n });
        go(0);
      } else F({ ...f, [key]: n });
      return;
    }
    S(s);
    D(parse(s));
  };
  function mic() {
    if (rec) {
      rec.stop();
      R(null);
      return;
    }
    if (
      !confirm(
        t(
          "Use on-device dictation? You can also type your answer.|डिवाइस पर बोलें? सुविधा न हो तो काल्पनिक उत्तर लिखें।|डिव्हाइसवर बोला. सुविधा नसल्यास काल्पनिक उत्तरे लिहा.|ઉપકરણ પર બોલો. સુવિધા ન હોય તો કાલ્પનિક જવાબ લખો.",
        ),
      )
    )
      return;
    const r = listen(langs[l], acceptSpeech, err);
    if (r) {
      r.onend = () => R(null);
      R(r);
    }
  }
  return (
    <>
      <ReadingTools l={l} title={t(id >= 0 ? schemes[id] : tabs[tab])} />
      <header className="top">
        <div className="wrap bar">
          <button className="brand" onClick={() => go(0)}>
            <img src="/mark.svg" width="34" alt="" />
            HaqEngine
          </button>
          <nav>
            {(worker ? [0, 3, 1, 2] : [0, 1, 2]).map((i) => {
              const Icon = [ListChecks, Files, Bell, Layers][i];
              return (
                <button
                  key={i}
                  aria-current={
                    i === (id >= 0 && worker ? 3 : tab) ? "page" : undefined
                  }
                  className={
                    i === (id >= 0 && worker ? 3 : tab) ? "selected" : ""
                  }
                  onClick={() => go(i)}
                >
                  <Icon size={18} />
                  {t(tabs[i])}
                  {i === 2 && unread > 0 && (
                    <span className="count">{unread}</span>
                  )}
                </button>
              );
            })}
          </nav>
          <div className="accountTools">
            {" "}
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
            <details className="accountMenu" ref={menu}>
              <summary aria-label="Account">
                <UserRound size={18} />
                <ChevronDown size={14} />
              </summary>
              <div>
                <strong>{user?.alias || t("Guest|अतिथि|पाहुणे|મહેમાન")}</strong>
                {user?.token && (
                  <FamilyPanel
                    user={user}
                    update={update}
                    t={t}
                    onRefresh={async () => {
                      try {
                        update(await api("resume", {}, user.token));
                      } catch {
                        /* keep the current view if the refresh fails */
                      }
                    }}
                  />
                )}
                <button
                  onClick={() => {
                    if (
                      Object.keys(f).length &&
                      !confirm(
                        t(
                          "Clear current answers? Saved profiles stay unchanged.|वर्तमान उत्तर हटाएँ?|चालू उत्तरे काढायची?|હાલના જવાબો સાફ કરવા છે?",
                        ),
                      )
                    )
                      return;
                    F({});
                    S("");
                    D(null);
                    V(2);
                    K([]);
                    stage(null);
                    setChat({});
                    reset(session + 1);
                    go(0);
                  }}
                >
                  <RotateCcw size={16} />
                  {t("Clear session|सत्र मिटाएँ|सत्र साफ करा|સત્ર સાફ કરો")}
                </button>
                {worker && (
                  <button
                    onClick={() => {
                      if (
                        Object.keys(f).length &&
                        !confirm(
                          t(
                            "Replace current answers with a sample?|नमूना लोड करें?|नमुना वापरायचा?|નમૂનો વાપરવો છે?",
                          ),
                        )
                      )
                        return;
                      F({
                        ...sample(0),
                        ...sample(1),
                        age: "65",
                        bank: "1",
                        debit: "1",
                        family: "4",
                        children: "1",
                      });
                      K([]);
                      stage(null);
                      setChat({});
                      reset(session + 1);
                      go(0);
                    }}
                  >
                    <Layers size={16} />
                    {t("Use sample answers|नमूना उत्तर|नमुना उत्तरे|નમૂના જવાબો")}
                  </button>
                )}
                {worker && (
                  <button
                    onClick={async () => {
                      try {
                        if (user.token) await api("logout", {}, user.token);
                      } catch {
                        /* Sign out locally even if the session was already gone. */
                      } finally {
                        clearSession();
                        location.replace("/");
                      }
                    }}
                  >
                    <LogOut size={16} />
                    {user.guest
                      ? t("Sign in|साइन इन|प्रवेश करा|સાઇન ઇન")
                      : t("Sign out|बाहर जाएँ|बाहेर पडा|સાઇન આઉટ")}
                  </button>
                )}
              </div>
            </details>
          </div>
        </div>
      </header>
      <main
        id="content"
        tabIndex={-1}
        key={member}
        className={
          "wrap workspace " +
          (id >= 0 || tab === 1 || tab === 2 ? "compact" : "")
        }
      >
        {user?.token && (
          <div className="familyPicker">
            <label>
              {t("Checking for|किसके लिए|कोणासाठी|કોના માટે")}{" "}
              <select
                disabled={saving}
                value={member}
                onChange={(e) => {
                  const slot = e.target.value;
                  if (
                    (pending ||
                      text ||
                      Object.keys(chat).length ||
                      JSON.stringify(f) !==
                        JSON.stringify(active?.facts || {})) &&
                    !confirm(
                      t(
                        "Switch profiles and discard this unsaved conversation?|बिना सहेजे प्रोफ़ाइल बदलें?|न जतन करता प्रोफाइल बदलायचे?|સાચવ્યા વિના પ્રોફાઇલ બદલવી છે?",
                      ),
                    )
                  )
                    return;
                  choose(slot);
                  F(
                    (slot === "self"
                      ? user.profile
                      : user.profile?.members?.[slot])?.facts || {},
                  );
                  S("");
                  D(null);
                  V(2);
                  K([]);
                  stage(null);
                  setChat({});
                  setSyncError("");
                  reset(session + 1);
                  go(0);
                }}
              >
                <option value="self">{t(people.self)}</option>
                {(user.family?.connected || []).map((c: any) => (
                  <option key={c.id} value={"link:" + c.id}>
                    {c.label || c.id}
                  </option>
                ))}
              </select>
            </label>
            {member !== "self" && (
              <small>
                {member.startsWith("link:")
                  ? t(
                      "Screening on behalf of a connected family account.|जुड़े परिवार खाते की ओर से जाँच।|जोडलेल्या कुटुंब खात्याच्यावतीने तपासणी.|જોડાયેલ કુટુંબ ખાતા વતી તપાસ.",
                    )
                  : t(
                      "Answer as this person with their permission. Saved answers are visible in this account.|उनकी अनुमति से उनकी ओर से उत्तर दें।|त्यांच्या संमतीने उत्तरे द्या.|તેમની સંમતિથી જવાબ આપો.",
                    )}
              </small>
            )}
          </div>
        )}
        {user?.notified === false && (
          <p role="alert">
            Signed in. We could not deliver the sign-in notice.
          </p>
        )}
        {worker && changed && (f.age || f._focus) && tab !== 2 && (
          <div className="updateBar">
            <span>
              {syncError ||
                t(
                  "Monitoring uses your saved answers.|पुराने उत्तर सहेजे हैं।|जतन केलेली उत्तरे वापरली जातील.|સાચવેલા જવાબો વપરાય છે.",
                )}
            </span>
            <button className="chip" disabled={saving} onClick={sync}>
              {t("Update saved answers|उत्तर सहेजें|उत्तरे जतन करा|જવાબ સાચવો")}
            </button>
          </div>
        )}
        {worker && (tab === 1 || tab === 3) && !complete && (
          <section className="panel">
            <h2>
              {t(
                "Complete your eligibility check first|पहले पात्रता जाँच पूरी करें|आधी पात्रता तपासा|પહેલાં પાત્રતા તપાસો",
              )}
            </h2>
            <button className="primary" onClick={() => go(0)}>
              {t(tabs[0])} →
            </button>
          </section>
        )}
        {worker && tab === 3 && complete && (
          <Schemes
            documents={()=>go(1)}
            change={F}
            f={f}
            l={l}
            extras={user.extras}
            statuses={statuses}
            open={(i) => go(0, i)}
          />
        )}
        {tab === 0 && id < 0 && (
          <>
            {worker ? (
              <Interview
                chat={chat}
                setChat={setChat}
                key={session}
                user={user}
                f={f}
                save={F}
                pending={pending}
                stage={stage}
                l={l}
                go={go}
                skip={skip}
                K={K}
              />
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
            {!worker && (
              <>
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
              </>
            )}
            {(!worker || user.guest) && (
              <Vault key={session} t={t} facts={f} restore={F} />
            )}
          </>
        )}
        {tab === 0 && id >= 0 && (
          <>
            <button className="backLink" onClick={() => go(worker ? 3 : 0)}>
              ← {t(tabs[worker ? 3 : 0])}
            </button>
            <h1>{t(schemes[id])}</h1>
            <div className="row">
              {!worker && (
                <button
                  className="chip"
                  onClick={() =>
                    F(worker ? { ...f, ...sample(id) } : sample(id))
                  }
                >
                  {t("Load fictional example|उदाहरण भरें|उदाहरण भरा|ઉદાહરણ ભરો")}
                </button>
              )}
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
                {worker ? (
                  <Narrator
                    l={l}
                    field={a.missing[0]?.key || a.status}
                    compact
                  />
                ) : (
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
                )}
              </div>
              {a.status === "missing" &&
                (worker ? (
                  <CloudMic
                    field={a.missing[0].key}
                    title={t(labels[a.missing[0].key])}
                    message=""
                    ai={false}
                    disabled={false}
                    onStart={silence}
                    token={user.token}
                    l={l}
                    reply={acceptSpeech}
                  />
                ) : (
                  <button className="primary" onClick={mic}>
                    <Mic />
                    {rec
                      ? t("Stop|रोकें|थांबा|બંધ")
                      : t(
                          "Answer by voice|बोलकर जवाब दें|बोलून उत्तर द्या|બોલીને જવાબ આપો",
                        )}
                  </button>
                ))}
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
                    {worker ? (
                      <Narrator compact l={l} field={key} />
                    ) : (
                      <button
                        aria-label="Speak"
                        onClick={() => speak(t(labels[key]), langs[l]) || err()}
                      >
                        <Volume2 size={17} />
                      </button>
                    )}
                    {b ? (
                      <select {...props}>
                        <option value="">{t("Choose|चुनें|निवडा|પસંદ કરો")}</option>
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
              {!id && (!worker || a.status === "possible") && (
                <button className="primary" onClick={() => go(1)}>
                  {t(tabs[1])}
                  <ArrowRight />
                </button>
              )}
              {worker && <SourceCheck url={portals[id]} l={l} />}
              <a href={portals[id]} target="_blank" rel="noreferrer">
                {new URL(portals[id]).host} <ExternalLink size={14} />
              </a>
            </div>
          </>
        )}
        {worker &&
          tab === 1 &&
          complete &&
          (matches.length ? (
            <Documents facts={f} matches={matches} l={l} />
          ) : (
            <p>
              {t(
                "No documents needed yet|अभी दस्तावेज़ आवश्यक नहीं|सध्या कागदपत्रांची गरज नाही|હાલ દસ્તાવેજોની જરૂર નથી",
              )}
            </p>
          ))}
        {tab === 1 && (!worker || matches.some((m) => m.i === 0)) && (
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
              <Tracking
                member={member}
                user={user}
                f={f}
                update={update}
                t={t}
              />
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
            "Files stay on this device. Session clears after 5 minutes of inactivity.|दस्तावेज़ इसी डिवाइस पर रहते हैं। स्वतंत्र सेवा।|दस्तऐवज या उपकरणावरच राहतात. स्वतंत्र सेवा.|દસ્તાવેજ આ ઉપકરણ પર રહે છે. સ્વતંત્ર સેવા.",
          )}
        </footer>
      </main>
      {worker && (
        <Help
          tab={tab}
          token={user?.token || ""}
          ai={!!user?.ai}
          l={l}
          go={go}
        />
      )}
    </>
  );
}
document.documentElement.lang = langs[Number(localStorage.lang) || 0];
const t_startup = translate(Number(localStorage.lang) || 0);
function FamilyPanel({
  user,
  update,
  t,
  onRefresh,
}: {
  user: any;
  update: (x: any) => void;
  t: (s: string) => string;
  onRefresh: () => Promise<void>;
}) {
  const [email, E] = state("");
  const [note, N] = state("");
  const [busy, B] = state(false);
  const pending = user.family?.pending || [];
  const connected = user.family?.connected || [];
  const act = async (path: string, body: any) => {
    B(true);
    N("");
    try {
      await api(path, body, user.token);
      E("");
      await onRefresh();
    } catch (e) {
      N((e as Error).message);
    } finally {
      B(false);
    }
  };
  return (
    <details className="familyPanel">
      <summary>
        <Users size={16} />
        {t("Family|परिवार|कुटुंब|પરિવાર")}
        {pending.length > 0 && <span className="count">{pending.length}</span>}
      </summary>
      {note && (
        <p role="alert" className="familyNote">
          {note}
        </p>
      )}
      {pending.map((p: any) => (
        <div key={p.id} className="familyRow">
          <span>{p.label || p.id}</span>
          <button
            className="chip"
            disabled={busy}
            onClick={() => act("family/accept", { id: p.id, label: user.alias || "" })}
          >
            {t("Connect|जोड़ें|जोडा|જોડો")}
          </button>
        </div>
      ))}
      {connected.map((c: any) => (
        <div key={c.id} className="familyRow">
          <span>{c.label || c.id}</span>
          <button
            className="chip"
            disabled={busy}
            onClick={() => {
              if (confirm(t("Remove this connection?|कनेक्शन हटाएँ?|जोडणी काढायची?|જોડાણ દૂર કરવું છે?")))
                act("family/remove", { id: c.id });
            }}
          >
            {t("Remove|हटाएँ|काढा|દૂર કરો")}
          </button>
        </div>
      ))}
      <form
        className="familyInvite"
        onSubmit={(e) => {
          e.preventDefault();
          if (email.trim())
            act("family/invite", { email, label: user.alias || "" });
        }}
      >
        <input
          type="text"
          required
          value={email}
          placeholder={t(
            "their email or username|उनका ईमेल या उपयोगकर्ता नाम|त्यांचा ईमेल किंवा वापरकर्तानाव|તેમનો ઈમેલ અથવા વપરાશકર્તાનામ",
          )}
          onChange={(e) => E(e.target.value)}
        />
        <button className="chip" disabled={busy}>
          <UserPlus size={14} />
          {t("Invite|आमंत्रित करें|आमंत्रित करा|આમંત્રણ")}
        </button>
      </form>
    </details>
  );
}
function Start() {
  const [user, update] = state<any>(null);
  const [ready, setReady] = state(!worker);
  React.useEffect(() => {
    if (!worker) return;
    localStorage.removeItem(TOKEN_KEY);
    if (location.hash === "#staff") return;
    const saved = sessionStorage.getItem(TOKEN_KEY);
    if (!saved) {
      setReady(true);
      return;
    }
    let alive = true;
    api("resume", {}, saved)
      .then((session) => {
        if (alive) update({ ...session, token: saved });
      })
      .catch(() => sessionStorage.removeItem(TOKEN_KEY))
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  if (worker && location.hash === "#staff") return <Staff />;
  if (worker && !ready)
    return (
      <main className="wrap workspace" aria-busy="true">
        <p>{t_startup("Checking your sign-in…|साइन-इन जाँच रहे हैं…|साइन-इन तपासत आहे…|સાઇન-ઇન તપાસી રહ્યા છીએ…")}</p>
      </main>
    );
  if (worker && !user) return <Account onLogin={update} />;
  return <App user={user} update={update} />;
}
function Session() {
  const [epoch, restart] = state(0);
  const [warn, warning] = state(false);
  React.useEffect(() => {
    let timer: number, reminder: number;
    const clear = () => {
      window.speechSynthesis?.cancel();
      warning(false);
      clearSession();
      restart((n) => n + 1);
    };
    const arm = () => {
      clearTimeout(timer);
      clearTimeout(reminder);
      warning(false);
      reminder = window.setTimeout(() => warning(true), 240000);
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
      clearTimeout(reminder);
      events.forEach((e) => window.removeEventListener(e, arm));
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  return (
    <>
      <Start key={epoch} />
      {warn && (
        <div role="alert" className="timeout">
          {translate(Number(localStorage.lang) || 0)(
            "Session clears in one minute. Tap or press any key to continue.|सत्र एक मिनट में समाप्त होगा। जारी रखने के लिए कोई कुंजी दबाएँ।|सत्र एका मिनिटात संपेल. सुरू ठेवण्यासाठी टॅप करा.|એક મિનિટમાં સત્ર સમાપ્ત થશે. ચાલુ રાખવા ટૅપ કરો.",
          )}
        </div>
      )}
    </>
  );
}
installErrorReporting();
createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <Session />
  </ErrorBoundary>,
);
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("/sw.js", { updateViaCache: "none" })
    .catch(() => {});
