import React, { useState } from "react";
import { api } from "../services/api";
import { assessment } from "../services/catalog";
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
  const current = assessment(f, user.extras);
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
        update((prev: any) =>
          prev?.token === user.token ? { ...prev, push: !user.push } : prev,
        );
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
        update((prev: any) =>
          prev?.token === user.token
            ? { ...prev, ...data, profile: data }
            : prev,
        );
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
      {!current.complete && (
        <p>
          {t(
            "Finish eligibility before saving.|पहले पात्रता जाँच पूरी करें।|पात्रता तपासणी पूर्ण करा.|પાત્રતા તપાસ પૂર્ણ કરો.",
          )}
        </p>
      )}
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
          disabled={busy || !f.age || !current.complete}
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
      {user.profile?.inbox
        ?.filter((item: any) => current.matches.some((m) => m.url === item.url))
        .map((item: any, i: number) => (
          <div className="notice" key={i}>
            <a href={item.url} target="_blank" rel="noreferrer">
              {t(item.title)} ↗{" "}
              {item.sourceChange &&
                t(
                  "· Source changed, verify rules|· नियम जाँचें|· नियम तपासा|· નિયમો તપાસો",
                )}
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
