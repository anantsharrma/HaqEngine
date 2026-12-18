import React, { useState } from "react";
import { translate } from "../rules";
import { api } from "../services/api";
import { saveSession } from "./Account";
export function EmailSignIn({
  l,
  onLogin,
  back,
}: {
  l: number;
  onLogin: (x: any) => void;
  back: () => void;
}) {
  const t = translate(l);
  const [email, address] = useState(""),
    [challenge, issued] = useState(""),
    [code, enter] = useState(""),
    [busy, wait] = useState(false),
    [error, report] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    wait(true);
    report("");
    try {
      if (!challenge) issued((await api("email/start", { email })).challenge);
      else {
        const session = {
          ...(await api("email/verify", { email, challenge, code })),
          alias: email.trim().toLowerCase(),
        };
        saveSession(session);
        onLogin(session);
      }
    } catch (err) {
      report((err as Error).message);
    } finally {
      wait(false);
      enter("");
    }
  }
  return (
    <form onSubmit={submit}>
      <h2>{t("Email sign-in|ईमेल से प्रवेश|ईमेलने प्रवेश|ઈમેલથી પ્રવેશ")}</h2>
      <p>
        {challenge
          ? t(
              "Enter the eight-digit code within ten minutes.|दस मिनट में आठ अंक डालें।|दहा मिनिटांत आठ अंक भरा.|દસ મિનિટમાં આઠ અંક દાખલ કરો.",
            )
          : t(
              "New here? Verifying your email creates a separate account.|ईमेल सत्यापन से अलग खाता बनेगा।|ईमेल पडताळणीने स्वतंत्र खाते तयार होईल.|ઈમેલ ચકાસવાથી અલગ ખાતું બનશે.",
            )}
      </p>
      <label>
        {t("Email address|ईमेल|ईमेल|ઈમેલ")}
        <input
          required
          autoComplete="email"
          type="email"
          maxLength={254}
          readOnly={!!challenge}
          value={email}
          onChange={(e) => address(e.target.value)}
        />
      </label>
      {challenge && (
        <label>
          {t("Sign-in code|कोड|कोड|કોડ")}
          <input
            required
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{8}"
            maxLength={8}
            value={code}
            onChange={(e) => enter(e.target.value)}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="primary">
        {busy
          ? "…"
          : challenge
            ? t("Verify and sign in|प्रवेश करें|प्रवेश करा|પ્રવેશ કરો")
            : t("Send code|कोड भेजें|कोड पाठवा|કોડ મોકલો")}
      </button>
      {challenge && (
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() => {
            issued("");
            report("");
          }}
        >
          {t("Change email or resend|ईमेल बदलें|ईमेल बदला|ઈમેલ બદલો")}
        </button>
      )}
      <button
        type="button"
        className="secondary"
        disabled={busy}
        onClick={back}
      >
        {t("Use username|यूज़रनेम से प्रवेश|नावाने प्रवेश|નામથી પ્રવેશ")}
      </button>
    </form>
  );
}
