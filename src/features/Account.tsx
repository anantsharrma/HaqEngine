import React, { useState } from "react";
import { api, proof } from "../services/api";
import { langs, names, translate } from "../rules";
import { ShieldCheck, ArrowRight, Globe2, Eye, EyeOff } from "lucide-react";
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
      onLogin({ ...v, alias: id });
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
      P("");
    }
  }
  const [visible, show] = useState(false);
  return (
    <main className="auth">
      <section className="portrait">
        <div className="brand">
          <img src="/mark.svg" width="38" alt="" />
          HaqEngine
        </div>
        <div className="caption">
          <span className="accent" />
          <h1>
            {t(
              "Find the benefits your family may qualify for.|अपने परिवार के लिए योजनाएँ खोजें।|कुटुंबासाठी योग्य योजना शोधा.|તમારા પરિવાર માટે યોજનાઓ શોધો.",
            )}
          </h1>
          <p>
            {t(
              "Check eligibility, prepare documents and follow new opportunities in your language.|अपनी भाषा में पात्रता जाँचें, दस्तावेज़ तैयार करें और नई योजनाओं की जानकारी पाएँ।|पात्रता तपासा, कागदपत्रे तयार करा आणि नवीन योजना शोधा.|પાત્રતા તપાસો, દસ્તાવેજો તૈયાર કરો અને નવી યોજનાઓ શોધો.",
            )}
          </p>
        </div>
      </section>
      <div className="access">
        <div className="accessTop">
          <div className="brand">
            <img src="/mark.svg" width="30" alt="" />
            HaqEngine
          </div>
          <label className="lang">
            <Globe2 size={16} />
            <select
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
          </label>
        </div>
        <form onSubmit={start}>
          <h2>
            {create
              ? t("Create your account|खाता बनाएँ|खाते तयार करा|ખાતું બનાવો")
              : t("Welcome back|स्वागत है|पुन्हा स्वागत आहे|સ્વાગત છે")}
          </h2>
          <p>
            {create
              ? t(
                  "Track your matches and get updates on new schemes.|नई योजनाओं की जानकारी पाएँ।|नवीन योजनांचे अपडेट मिळवा.|નવી યોજનાઓની માહિતી મેળવો.",
                )
              : t(
                  "Sign in to continue your eligibility check.|पात्रता जाँच जारी रखने के लिए साइन इन करें।|पात्रता तपासण्यासाठी प्रवेश करा.|પાત્રતા તપાસવા સાઇન ઇન કરો.",
                )}
          </p>
          <label>
            {t("Username|यूज़रनेम|वापरकर्ता नाव|વપરાશકર્તા નામ")}
            <input
              required
              autoComplete="username"
              spellCheck={false}
              autoCapitalize="none"
              pattern="[a-zA-Z0-9_]{3,32}"
              placeholder={t(
                "Enter your username|यूज़रनेम लिखें|वापरकर्ता नाव लिहा|નામ લખો",
              )}
              value={alias}
              onChange={(e) => A(e.target.value)}
            />
          </label>
          {create && (
            <p className="hint">
              {t(
                "Use 3–32 letters, numbers or underscores. Avoid personal details.|3–32 अंग्रेज़ी अक्षर, अंक या _ रखें।|३–३२ इंग्रजी अक्षरे, अंक किंवा _ वापरा.|૩–૩૨ અંગ્રેજી અક્ષર, અંક અથવા _ વાપરો.",
              )}
            </p>
          )}
          <label htmlFor="password">{t("Password|पासवर्ड|पासवर्ड|પાસવર્ડ")}</label>
          <div className="pass">
            <input
              required
              id="password"
              type={visible ? "text" : "password"}
              minLength={12}
              maxLength={128}
              autoComplete={create ? "new-password" : "current-password"}
              placeholder={
                create
                  ? t(
                      "At least 12 characters|कम से कम 12 अक्षर|किमान १२ अक्षरे|ઓછામાં ઓછા ૧૨ અક્ષર",
                    )
                  : t("Enter your password|पासवर्ड लिखें|पासवर्ड लिहा|પાસવર્ડ લખો")
              }
              value={pass}
              onChange={(e) => P(e.target.value)}
            />
            <button
              type="button"
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => show(!visible)}
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {err && <p role="alert">{err}</p>}
          <button className="primary" type="submit" disabled={busy}>
            {busy
              ? "…"
              : create
                ? t("Create account|खाता बनाएँ|खाते तयार करा|ખાતું બનાવો")
                : t("Sign in|साइन इन|प्रवेश करा|સાઇન ઇન")}
            <ArrowRight size={18} />
          </button>
          <div className="or">{t("or|या|किंवा|અથવા")}</div>
          <button
            type="button"
            className="secondary"
            onClick={() => onLogin({ guest: true })}
          >
            {t("Continue as guest|अतिथि के रूप में देखें|पाहुणे म्हणून पहा|મહેમાન તરીકે જુઓ")}
          </button>
          <div className="switch">
            {create
              ? t("Already registered?|पहले से खाता है?|खाते आहे का?|ખાતું છે?")
              : t(
                  "New to HaqEngine?|पहली बार आए हैं?|पहिल्यांदा आलात?|પ્રથમ મુલાકાત?",
                )}{" "}
            <button
              type="button"
              onClick={() => {
                C(!create);
                E("");
                show(false);
                P("");
              }}
            >
              {create
                ? t("Sign in|साइन इन|प्रवेश करा|સાઇન ઇન")
                : t("Create account|खाता बनाएँ|खाते तयार करा|ખાતું બનાવો")}
            </button>
          </div>
        </form>
        <footer>
          <ShieldCheck size={16} />
          {t(
            "Independent service. Use sample data during this preview.|स्वतंत्र सेवा। केवल नमूना डेटा इस्तेमाल करें।|स्वतंत्र सेवा. नमुना माहिती वापरा.|સ્વતંત્ર સેવા. નમૂનાની માહિતી વાપરો.",
          )}
        </footer>
      </div>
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
        {t("BACKGROUND CHECKS|स्वचालित जाँच|स्वयंचलित तपासणी|આપમેળે તપાસ")}
      </small>
      <h2>{t("Scheme alerts|आपकी सूचनाएँ|तुमच्या सूचना|તમારી સૂચનાઓ")}</h2>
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
              "Save your answers to check for new matches every three days.|स्वचालित जाँच के लिए उत्तर सहेजें।|तपासणीसाठी उत्तरे जतन करा.|તપાસ માટે જવાબ સાચવો.",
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
          <span>
            {t(
              "In-app alerts only|केवल ऐप में सूचनाएँ|फक्त अ‍ॅपमध्ये सूचना|માત્ર એપમાં સૂચનાઓ",
            )}
          </span>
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
      <details className="danger">
        <summary>{t("Account settings|खाता सेटिंग|खाते सेटिंग|ખાતા સેટિંગ")}</summary>
        <button onClick={() => run("delete")}>
          {t("Delete account|खाता हटाएँ|खाते हटवा|ખાતું કાઢો")}
        </button>
      </details>
    </section>
  );
}
