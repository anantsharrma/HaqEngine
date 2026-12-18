import { ReadingTools } from "./ReadingTools";
import { EmailSignIn } from "./EmailSignIn";
import React, { useState } from "react";
import { api, proof } from "../services/api";
import { langs, names, translate } from "../rules";
import { ShieldCheck, ArrowRight, Globe2, Eye, EyeOff } from "lucide-react";
export const TOKEN_KEY = "haq_session";
export function saveSession(session: any) {
  if (session?.token && !session.guest)
    sessionStorage.setItem(TOKEN_KEY, session.token);
}
export function clearSession() {
  sessionStorage.removeItem(TOKEN_KEY);
}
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
      saveSession({ ...v, alias: id });
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
      P("");
    }
  }
  const [email, mode] = useState(false);
  const [enabled, enable] = useState(false);
  React.useEffect(() => {
    api("email/status")
      .then((x) => enable(x.enabled))
      .catch(() => {});
  }, []);
  const [visible, show] = useState(false);
  return (
    <>
      <ReadingTools
        l={l}
        title={
          email
            ? t("Email sign-in|ईमेल से प्रवेश|ईमेलने प्रवेश|ઈમેલથી પ્રવેશ")
            : create
              ? t("Create account|खाता बनाएँ|खाते तयार करा|ખાતું બનાવો")
              : t("Sign in|साइन इन|प्रवेश करा|સાઇન ઇન")
        }
      />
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
        <div className="access" id="content" tabIndex={-1}>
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
          {email ? (
            <EmailSignIn l={l} onLogin={onLogin} back={() => mode(false)} />
          ) : (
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
              <label htmlFor="password">
                {t("Password|पासवर्ड|पासवर्ड|પાસવર્ડ")}
              </label>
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
                      : t(
                          "Enter your password|पासवर्ड लिखें|पासवर्ड लिहा|પાસવર્ડ લખો",
                        )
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
              {enabled && (
                <button
                  type="button"
                  disabled={busy}
                  className="secondary"
                  onClick={() => {
                    P("");
                    mode(true);
                  }}
                >
                  {t("Continue with email|ईमेल से प्रवेश|ईमेलने प्रवेश|ઈમેલથી પ્રવેશ")}
                </button>
              )}
              <div className="or">{t("or|या|किंवा|અથવા")}</div>
              <button
                type="button"
                className="secondary"
                onClick={() => onLogin({ guest: true, ai: true })}
              >
                {t(
                  "Continue as guest|अतिथि के रूप में देखें|पाहुणे म्हणून पहा|મહેમાન તરીકે જુઓ",
                )}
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
          )}
          <footer>
            <ShieldCheck size={16} />
            {t(
              "Independent service · Never enter passwords or IDs in chat.|स्वतंत्र सेवा। चैट में पासवर्ड या पहचान संख्या न डालें।|स्वतंत्र सेवा. चॅटमध्ये पासवर्ड किंवा ओळख क्रमांक देऊ नका.|સ્વતંત્ર સેવા. ચેટમાં પાસવર્ડ કે ઓળખ નંબર આપશો નહીં.",
            )}
          </footer>
        </div>
      </main>
    </>
  );
}
