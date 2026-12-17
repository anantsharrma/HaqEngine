import React, { useState } from "react";
import { labels, type Facts } from "./rules";
const enc = new TextEncoder();
const id = "haq.vault.1";
async function key(pass: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey(
    "raw",
    enc.encode(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", iterations: 600000, hash: "SHA-256", salt },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export default function Vault({
  facts,
  restore,
  t,
}: {
  facts: Facts;
  restore: (f: Facts) => void;
  t: (s: string) => string;
}) {
  const [msg, set] = useState(""),
    [pass, P] = useState("");
  const active = React.useRef(true);
  React.useEffect(
    () => () => {
      active.current = false;
    },
    [],
  );
  async function action(save: boolean) {
    try {
      if (save) {
        const salt = crypto.getRandomValues(new Uint8Array(16)),
          iv = crypto.getRandomValues(new Uint8Array(12));
        const data = await crypto.subtle.encrypt(
          { name: "AES-GCM", iv },
          await key(pass, salt),
          enc.encode(JSON.stringify(facts)),
        );
        if (!active.current) return;
        localStorage.setItem(
          id,
          JSON.stringify([[...salt], [...iv], [...new Uint8Array(data)]]),
        );
      } else {
        const [s, v, b] = JSON.parse(localStorage.getItem(id)!);
        const f = JSON.parse(
          new TextDecoder().decode(
            await crypto.subtle.decrypt(
              { name: "AES-GCM", iv: new Uint8Array(v) },
              await key(pass, new Uint8Array(s)),
              new Uint8Array(b),
            ),
          ),
        );
        if (
          !Object.keys(f).every(
            (k) => Object.hasOwn(labels, k) && typeof f[k] === "string",
          )
        )
          throw Error();
        if (active.current) restore(f);
      }
      P("");
      set("✓");
    } catch {
      P("");
      set(
        t(
          "Check passphrase or saved data|पासफ़्रेज़ या डेटा जाँचें|संकेतशब्द किंवा माहिती तपासा|પાસફ્રેઝ અથવા માહિતી તપાસો",
        ),
      );
    }
  }
  return (
    <details className="panel">
      <summary>
        {t(
          "Save answers on this device|इस डिवाइस पर उत्तर सहेजें|या उपकरणावर उत्तरे जतन करा|આ ઉપકરણ પર જવાબ સાચવો",
        )}
      </summary>
      <p>
        {t(
          "Encrypted. Session reset keeps saved answers. Forgetting your passphrase loses access.|एन्क्रिप्टेड। सत्र मिटाने पर भी सहेजे उत्तर रहेंगे। पासफ़्रेज़ याद रखें।|कूटबद्ध. सत्र बंद केल्यावर उत्तरे राहतात. संकेतशब्द लक्षात ठेवा.|એન્ક્રિપ્ટેડ. સત્ર પછી જવાબ રહે છે. પાસફ્રેઝ યાદ રાખો.",
        )}
      </p>
      <input
        type="password"
        value={pass}
        autoComplete="off"
        placeholder={t("Passphrase|पासफ़्रेज़|संकेतशब्द|પાસફ્રેઝ") + " (12+)"}
        onChange={(e) => P(e.target.value)}
      />
      <div className="row">
        <button
          disabled={pass.length < 12 || !Object.keys(facts).length}
          onClick={() => {
            if (
              !localStorage.getItem(id) ||
              confirm(t("Replace saved profile?|बदलें?|बदलायचे?|બદલો?"))
            )
              action(true);
          }}
        >
          {t("Save|सहेजें|जतन करा|સાચવો")}
        </button>
        <button disabled={pass.length < 12} onClick={() => action(false)}>
          {t("Unlock|खोलें|उघडा|ખોલો")}
        </button>
        <button
          onClick={() => {
            if (
              confirm(
                t(
                  "Delete saved answers?|सहेजे उत्तर मिटाएँ?|उत्तरे हटवा?|જવાબ કાઢો?",
                ),
              )
            ) {
              localStorage.removeItem(id);
              set("✓");
              P("");
            }
          }}
        >
          {t("Delete|मिटाएँ|हटवा|કાઢો")}
        </button>
      </div>
      {msg}
    </details>
  );
}
