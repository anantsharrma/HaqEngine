import React, { useEffect, useState as state } from "react";
import { schemes, portals } from "./rules";
export default function Alerts({ t }: { t: (s: string) => string }) {
  const [data, set] = state<any>(),
    [msg, M] = state("");
  useEffect(() => {
    if (import.meta.env.MODE === "pages") return;
    fetch("/api/news")
      .then((r) => r.json())
      .then(set)
      .catch(() => M("Offline"));
  }, []);
  if (import.meta.env.MODE === "pages")
    return (
      <section className="panel">
        <h1>{t("Scheme updates|योजना अपडेट|योजना बदल|યોજના અપડેટ")}</h1>
        <p>
          {t(
            "Notifications are off. Check the official sites for updates.|सूचनाएँ बंद हैं। आधिकारिक वेबसाइट देखें।|सूचना बंद आहेत. अधिकृत संकेतस्थळ पहा.|સૂચનાઓ બંધ છે. અધિકૃત વેબસાઇટ જુઓ.",
          )}
        </p>
        {schemes.map((s, i) => (
          <p key={i}>
            <a href={portals[i]} target="_blank" rel="noreferrer">
              {t(s)} ↗
            </a>
          </p>
        ))}
      </section>
    );
  async function toggle(id: number) {
    try {
      const reg = await navigator.serviceWorker.ready;
      const current = await reg.pushManager.getSubscription();
      if (id < 0 && !current) return;
      const sub =
        current ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: data.vapidPublicKey,
        }));
      const r = await fetch("/api/watch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub, topic: id }),
      });
      if (!r.ok) throw Error();
      if (id < 0) await sub.unsubscribe();
      M(id < 0 ? "✓ OFF" : "✓ " + t(schemes[id]));
    } catch {
      M(t("Unavailable|उपलब्ध नहीं|उपलब्ध नाही|ઉપલબ્ધ નથી"));
    }
  }
  return (
    <>
      <h1>{t("Scheme updates|योजना अपडेट|योजना बदल|યોજના અપડેટ")}</h1>
      <section className="panel">
        <p>
          {t(
            "Follow one scheme. Saves your browser subscription and topic.|एक योजना चुनें। ब्राउज़र सदस्यता और विषय सहेजे जाएँगे।|एक योजना निवडा. सदस्यता व विषय जतन होईल.|એક યોજના પસંદ કરો. સભ્યપદ અને વિષય સચવાશે.",
          )}
        </p>
        {data?.vapidPublicKey && "PushManager" in window
          ? [...schemes, "Unsubscribe|बंद करें|बंद करा|બંધ કરો"].map((s, i) => (
              <button
                className="chip"
                key={s}
                onClick={() => toggle(i === 2 ? -1 : i)}
              >
                {t(s)}
              </button>
            ))
          : t(
              "Push unavailable • Check here for updates|पुश बंद • बदलाव यहाँ देखें|सूचना बंद • बदल येथे पहा|પુશ બંધ • ફેરફાર અહીં જુઓ",
            )}
        <p role="status">{msg}</p>
      </section>
      {data?.items.length
        ? data.items.map((v: any) => (
            <div className="panel" key={v.id}>
              {t(schemes[v.topic])} · {v.stamp}
              <p>{v.note}</p>
            </div>
          ))
        : t("No published notices|कोई सूचना नहीं|सूचना नाही|કોઈ સૂચના નથી")}
    </>
  );
}
