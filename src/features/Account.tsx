import React, { useState } from "react";
import { api, proof } from "../services/api";
import { langs, names, translate } from "../rules";
import { ShieldCheck, ArrowRight } from "lucide-react";
export function Account({ onLogin }: { onLogin: (x: any) => void }) {
  const [l, L] = useState(+localStorage.lang || 0),
    t = translate(l);
  const [alias, A] = useState(""),
    [pass, P] = useState(""),
    [create, C] = useState(false),
    [err, E] = useState(""),
    [busy, B] = useState(false);
  async function start(e: React.FormEvent) {
    e.preventDefault();
    B(true);
    E("");
    try {
      const id = alias.trim().toLowerCase();
      const v = await api(create ? "register" : "login", {
        alias: id,
        proof: await proof(id, pass),
      });
      onLogin(v);
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
      P("");
    }
  }
  return (
    <main className="wrap welcome">
      <div className="row">
        <div className="brand">
          <img src="/mark.svg" width="37" /> HaqEngine
        </div>
        <select
          className="lang"
          aria-label="Language"
          value={l}
          onChange={(e) => {
            L(+e.target.value);
            localStorage.lang = e.target.value;
            document.documentElement.lang = langs[+e.target.value];
          }}
        >
          {names.map((s, i) => (
            <option key={s} value={i}>
              {s}
            </option>
          ))}
        </select>
      </div>
      <div className="entry">
        <section className="hero">
          <small>ENIGMA 2.0　/　EN2–53</small>
          <h1>
            {t(
              "Find support for your family.|अपने परिवार के लिए योजनाएँ खोजें।|कुटुंबासाठी योजना शोधा.|તમારા પરિવાર માટે યોજનાઓ શોધો.",
            )}
          </h1>
          <p>
            {t(
              "Answer in your language. See why a scheme may fit, prepare a draft and track new matches.|अपनी भाषा में उत्तर दें, योजनाएँ खोजें और दस्तावेज़ तैयार करें।|तुमच्या भाषेत उत्तर द्या, योजना शोधा व मसुदा तयार करा.|તમારી ભાષામાં જવાબ આપો, યોજનાઓ શોધો અને ડ્રાફ્ટ બનાવો.",
            )}
          </p>
        </section>
        <form className="panel" onSubmit={start}>
          <small>HAQENGINE　/　DEMO</small>
          <h2>
            {create
              ? t("Create account|खाता बनाएँ|खाते तयार करा|ખાતું બનાવો")
              : t("Sign in|साइन इन|प्रवेश करा|સાઇન ઇન")}
          </h2>
          <label>
            {t("Fictional alias|काल्पनिक नाम|काल्पनिक नाव|કાલ્પનિક નામ")}
            <input
              required
              pattern="[a-zA-Z0-9_]{3,32}"
              placeholder="demo_family"
              autoComplete="username"
              value={alias}
              onChange={(e) => A(e.target.value)}
            />
          </label>
          <label>
            {t(
              "Password · 12+ characters|पासवर्ड · 12+ अक्षर|पासवर्ड · १२+ अक्षरे|પાસવર્ડ · ૧૨+ અક્ષર",
            )}
            <input
              required
              type="password"
              minLength={12}
              maxLength={128}
              autoComplete={create ? "new-password" : "current-password"}
              value={pass}
              onChange={(e) => P(e.target.value)}
            />
          </label>
          {err && <p role="alert">{err}</p>}
          <button disabled={busy} className="primary">
            {busy
              ? "…"
              : create
                ? t("Create & continue|खाता बनाएँ|खाते तयार करा|ખાતું બનાવો")
                : t("Sign in|साइन इन|प्रवेश करा|સાઇન ઇન")}{" "}
            <ArrowRight size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              C(!create);
              E("");
            }}
          >
            {create
              ? t("Back to sign in|वापस|मागे|પાછા")
              : t(
                  "Create a demo account|डेमो खाता बनाएँ|डेमो खाते उघडा|ડેમો ખાતું બનાવો",
                )}
          </button>
          <button
            type="button"
            className="chip"
            onClick={() => onLogin({ guest: true })}
          >
            {t("Explore as guest|अतिथि के रूप में देखें|पाहुणे म्हणून पहा|મહેમાન તરીકે જુઓ")}
          </button>
        </form>
      </div>
      <footer>
        <ShieldCheck />
        {t(
          "Fictional data only. Use a unique demo password. No government affiliation.|केवल काल्पनिक डेटा। अलग पासवर्ड रखें। सरकारी सेवा नहीं।|फक्त काल्पनिक माहिती. वेगळा पासवर्ड वापरा.|ફક્ત કાલ્પનિક માહિતી. અલગ પાસવર્ડ વાપરો.",
        )}
      </footer>
    </main>
  );
}
export function Tracking({
  user,
  f,
  update,
  t,
}: {
  user: any;
  f: Record<string, string>;
  update: (x: any) => void;
  t: (s: string) => string;
}) {
  const [msg, M] = useState(""),
    [busy, B] = useState(false);
  async function run(action: string) {
    B(true);
    M("");
    try {
      if (action === "test-push") {
        await api("test-push", {}, user.token);
        M("Test queued for the next scheduler run (up to 10 min).");
        return;
      }
      if (action === "push") {
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<never>((_, reject) =>
            setTimeout(
              () => reject(Error("Offline resources not ready")),
              10000,
            ),
          ),
        ]);
        let sub = await reg.pushManager.getSubscription();
        if (!user.push && !sub)
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: user.key,
          });
        await api("push", { subscription: user.push ? null : sub }, user.token);
        if (user.push) await sub?.unsubscribe();
        update({ ...user, push: !user.push });
      } else if (action === "delete") {
        if (
          confirm("Delete your account, saved answers and alert subscription?")
        ) {
          await api("delete", {}, user.token);
          location.replace("/");
        }
      } else {
        if (
          action === "save" &&
          !confirm(
            t(
              "Save confirmed answers encrypted on the server for checks every 72 hours? Files and transcripts stay out of the profile.|हर 72 घंटे की जाँच के लिए उत्तर सर्वर पर सहेजें?|दर ७२ तासांनी तपासणीसाठी उत्तरे सर्व्हरवर जतन करायची?|દર ૭૨ કલાકે તપાસ માટે જવાબ સર્વર પર સાચવવા છે?",
            ),
          )
        )
          return;
        const data = await api(
          action,
          action === "save" ? { facts: f } : {},
          user.token,
        );
        update({ ...user, ...data, profile: data });
        M(t("Scan complete|जाँच पूरी|तपासणी पूर्ण|તપાસ પૂર્ણ"));
      }
    } catch (e) {
      M((e as Error).message);
    } finally {
      B(false);
    }
  }
  return (
    <section className="panel tracker">
      <small>
        72 H　/　{t("BACKGROUND CHECKS|स्वचालित जाँच|स्वयंचलित तपासणी|આપમેળે તપાસ")}
      </small>
      <h2>{t("Your match alerts|आपकी सूचनाएँ|तुमच्या सूचना|તમારી સૂચનાઓ")}</h2>
      {user.checked && (
        <p>
          {t("Last checked|पिछली जाँच|शेवटची तपासणी|છેલ્લી તપાસ")} ·{" "}
          {new Date(user.checked).toLocaleString()}
        </p>
      )}
      <p>
        {user.due
          ? t("Next check|अगली जाँच|पुढील तपासणी|આગામી તપાસ") +
            " · " +
            new Date(user.due).toLocaleString()
          : t(
              "Save your answers to enable background matching.|स्वचालित जाँच के लिए उत्तर सहेजें।|तपासणीसाठी उत्तरे जतन करा.|તપાસ માટે જવાબ સાચવો.",
            )}
      </p>
      <div className="row">
        <button
          className="primary"
          disabled={busy || !f.age}
          onClick={() => run("save")}
        >
          {t("Save & monitor|सहेजें और जाँचें|जतन करून तपासा|સાચવો અને તપાસો")}
        </button>
        {user.due && (
          <button
            disabled={busy}
            className="chip"
            onClick={() => run("rescan")}
          >
            {t("Rescan saved profile|फिर जाँचें|पुन्हा तपासा|ફરી તપાસો")}
          </button>
        )}
        {user.push && (
          <button
            disabled={busy}
            className="chip"
            onClick={() => run("test-push")}
          >
            Test notification
          </button>
        )}
        {user.key && "PushManager" in window ? (
          <button disabled={busy} className="chip" onClick={() => run("push")}>
            {user.push ? "Disable push" : "Enable push"}
          </button>
        ) : (
          <span>In-app alerts only</span>
        )}
      </div>
      <p role="status">{busy ? "…" : msg}</p>
      {user.profile?.inbox?.map((item: any, i: number) => (
        <div className="notice" key={i}>
          <a href={item.url} target="_blank" rel="noreferrer">
            {t(item.title)} ↗
          </a>
          <span>{new Date(item.at).toLocaleDateString()}</span>
        </div>
      ))}
      <button onClick={() => run("delete")}>
        {t("Delete account|खाता हटाएँ|खाते हटवा|ખાતું કાઢો")}
      </button>
    </section>
  );
}
