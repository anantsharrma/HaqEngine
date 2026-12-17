import React, { useEffect, useRef, useState } from "react";
import { Mic, Volume2, ArrowRight } from "lucide-react";
import { questions, valid, numeric, screen } from "../services/catalog";
import { api } from "../services/api";
import { type Facts, langs, translate, assess, sample } from "../rules";
import { parse, answer, listen, speak } from "../voice";
export function Interview({
  f,
  save,
  user,
  l,
}: {
  f: Facts;
  save: (f: Facts) => void;
  user: any;
  l: number;
}) {
  const t = translate(l),
    [s, S] = useState(""),
    [msg, M] = useState(""),
    [draft, D] = useState<Facts>({}),
    [skip, K] = useState<string[]>([]),
    [busy, B] = useState(false),
    [reading, R] = useState(false),
    [listening, L] = useState(false);
  const mic = useRef<any>(null);
  const keys = [
    ...new Set([
      "age",
      "family",
      "children",
      "woman",
      "resident",
      "lpg",
      "bank",
      "debit",
      ...[0, 1].flatMap((i) => {
        const a = assess(f, i);
        return a.status === "excluded" ? [] : a.missing.map((x) => x.key);
      }),
      ...(user.extras || []).flatMap((x: any) => Object.keys(x.rules)),
    ]),
  ];
  const key = keys.find((k) => !valid(k, f[k]) && !skip.includes(k));
  const label = (k: string) => t(questions[k as keyof typeof questions]);
  const intro: Record<string, string> = {
    age: "How old are you?|आपकी उम्र कितनी है?|तुमचे वय किती आहे?|તમારી ઉંમર કેટલી છે?",
    woman:
      "Is the applicant a woman?|क्या आवेदक महिला हैं?|अर्जदार महिला आहे का?|અરજદાર મહિલા છે?",
    resident:
      "Do you live in Haryana and have Haryana domicile?|क्या आप हरियाणा में रहते हैं और वहाँ के मूल निवासी हैं?|तुम्ही हरियाणात राहता आणि तिथले अधिवासी आहात का?|શું તમે હરિયાણામાં રહો છો અને ત્યાંના મૂળ નિવાસી છો?",
    lpg: "Does anyone in your household already have an LPG connection?|क्या आपके परिवार में किसी के पास LPG कनेक्शन है?|घरी कुणाकडे LPG जोडणी आहे का?|ઘરમાં કોઈની પાસે LPG કનેક્શન છે?",
    annual:
      "What is your total yearly income including your spouse’s income?|आपकी और जीवनसाथी की कुल सालाना आय क्या है?|जोडीदारासह वार्षिक उत्पन्न किती आहे?|જીવનસાથી સાથે તમારી વાર્ષિક આવક કેટલી છે?",
  };
  const title = key
    ? t(intro[key] || label(key))
    : t(
        "Review your matches below|नीचे अपने परिणाम देखें|खाली निकाल पहा|નીચે પરિણામ જુઓ",
      );
  const binary = key && !numeric.includes(key);
  const yes = t("Yes|हाँ|होय|હા"),
    no = t("No|नहीं|नाही|ના");
  const value = (k: string, v: string) =>
    numeric.includes(k) ? v : v === "1" ? yes : no;
  const hint = t(
    "Type a reply or use your microphone|उत्तर लिखें या बोलें|लिहा किंवा बोला|લખો અથવા બોલો",
  );
  const unavailable = t(
    "Local voice unavailable. Please type.|आवाज़ उपलब्ध नहीं। लिखें।|आवाज उपलब्ध नाही. लिहा.|અવાજ ઉપલબ્ધ નથી. લખો.",
  );
  useEffect(() => {
    if (reading && key && !speak(title, langs[l])) {
      M(unavailable);
      R(false);
    }
  }, [title, reading]);
  useEffect(
    () => () => {
      if (mic.current) {
        mic.current.onresult = null;
        mic.current.abort();
      }
      window.speechSynthesis?.cancel();
    },
    [],
  );
  function dictate() {
    if (mic.current) {
      mic.current.stop();
      return;
    }
    window.speechSynthesis?.cancel();
    const r = listen(
      langs[l],
      (v) => {
        S(v);
        D({});
      },
      () => {
        M(unavailable);
        L(false);
      },
    );
    if (r) {
      L(true);
      mic.current = r;
      r.onend = () => {
        mic.current = null;
        L(false);
      };
    }
  }
  function commit(data: Facts) {
    const next = { ...f, ...data };
    if (next.children && next.family && +next.children >= +next.family) {
      M(t("Check dependent count|आश्रितों की संख्या जाँचें|संख्या तपासा|સંખ્યા તપાસો"));
      return;
    }
    save(next);
    D({});
    S("");
    M("");
  }
  async function review(ai = false) {
    if (!key) return;
    M("");
    B(true);
    try {
      let found: Facts = {};
      if (ai) {
        if (
          !confirm(
            t(
              "Send just this fictional message and question type to Gemini? Omit names, IDs and contacts.|केवल यह काल्पनिक संदेश और सवाल का प्रकार Gemini को भेजें? नाम या पहचान न लिखें।|काल्पनिक संदेश व प्रश्न प्रकार Gemini ला पाठवू?|કાલ્પનિક સંદેશ અને પ્રશ્નનો પ્રકાર Gemini ને મોકલવો છે?",
            ),
          )
        )
          return;
        const data = await api(
          "assistant",
          { message: s, lang: l, field: key },
          user.token,
        );
        found = data.facts;
        M(data.clarification || "");
      } else {
        found = parse(s);
        const direct = answer(s, !!binary);
        if (direct !== undefined) found[key] = direct;
      }
      found = Object.fromEntries(
        Object.entries(found).filter(([k, v]) => valid(k, v)),
      );
      D(found);
      if (!Object.keys(found).length && !ai)
        M(
          t(
            "Try a number, yes or no, or skip.|संख्या, हाँ या नहीं लिखें।|संख्या, होय किंवा नाही लिहा.|સંખ્યા, હા કે ના લખો.",
          ),
        );
    } catch {
      M(
        t(
          "Use guided input for now.|अभी सीधे उत्तर दें।|सध्या थेट उत्तर द्या.|હમણાં સીધો જવાબ આપો.",
        ),
      );
    } finally {
      B(false);
    }
  }
  const matched = screen(f, user.extras).filter(
    (a) => a.status === "possible",
  ).length;
  return (
    <section className="panel interview">
      <div className="row">
        <small>
          {t(
            "FAMILY INTERVIEW|परिवार की जानकारी|कुटुंबाची माहिती|પરિવારની માહિતી",
          )}
          　/　{Object.keys(f).length} ✓
        </small>
        <button
          className="chip"
          aria-pressed={reading}
          onClick={() => {
            if (reading) window.speechSynthesis?.cancel();
            R(!reading);
          }}
        >
          <Volume2 size={17} />
          {reading ? t("Mute|बंद|बंद|બંધ") : t("Read aloud|सुनें|ऐका|સાંભળો")}
        </button>
      </div>
      {Object.keys(f).length > 0 && (
        <div className="history">
          {Object.entries(f)
            .slice(-2)
            .map(([k, v]) => (
              <div key={k}>
                {label(k)} <b>{value(k, v)}</b>
              </div>
            ))}
        </div>
      )}
      <div className="bubble" aria-live="polite">
        <small>HAQ　✳</small>
        <h2>{title}</h2>
      </div>
      {key && (
        <>
          <details>
            <summary>
              {t("Why ask this?|यह क्यों पूछते हैं?|हे का विचारता?|આ કેમ પૂછો છો?")}
            </summary>
            <p>
              {["family", "children"].includes(key)
                ? t(
                    "This describes your household. Skip if you prefer. It does not decide the four built-in matches.|परिवार की जानकारी वैकल्पिक है। इससे चार योजनाओं का निर्णय नहीं होता।|कुटुंबाची माहिती ऐच्छिक आहे. चार योजनांचे निकाल बदलत नाहीत.|પરિવારની માહિતી વૈકલ્પિક છે. ચાર યોજનાઓનો નિર્ણય બદલાતો નથી.",
                  )
                : screen({}, user.extras)
                    .filter((r: any, i) =>
                      i < 2
                        ? assess({ pension: "1" }, i).rows.some(
                            (x) => x.key === key,
                          )
                        : Object.hasOwn(r.rules, key),
                    )
                    .map((x) => t(x.title))
                    .join(" · ")}
            </p>
          </details>
          <div className="row">
            {binary &&
              [yes, no].map((x, i) => (
                <button
                  className="chip"
                  disabled={busy}
                  key={x}
                  onClick={() => commit({ [key]: String(1 - i) })}
                >
                  {x}
                </button>
              ))}
            <button
              disabled={busy}
              onClick={() => {
                K([...skip, key]);
                D({});
                S("");
                M("");
              }}
            >
              {t("Skip for now|अभी छोड़ें|आत्ता वगळा|હમણાં છોડો")} →
            </button>
          </div>
          <div className="line">
            <input
              autoComplete="off"
              spellCheck={false}
              maxLength={500}
              placeholder={hint}
              aria-label={hint}
              value={s}
              disabled={busy}
              onChange={(e) => {
                D({});
                S(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && s) review();
              }}
            />
            <button aria-label="Microphone" className="chip" onClick={dictate}>
              {listening ? "◼" : <Mic size={18} />}
            </button>
            <button
              className="primary"
              disabled={busy || !s.trim()}
              onClick={() => review()}
            >
              {t("Review|जाँचें|तपासा|તપાસો")} <ArrowRight size={16} />
            </button>
          </div>
          {user.ai && (
            <button disabled={busy || !s.trim()} onClick={() => review(true)}>
              ✳{" "}
              {t(
                "Interpret with Gemini|Gemini से समझें|Gemini वापरा|Gemini વાપરો",
              )}
            </button>
          )}
          <p role="status">{busy ? "…" : msg}</p>
          {!!Object.keys(draft).length && (
            <div className="bubble">
              {Object.entries(draft).map(([k, v]) => (
                <p key={k}>
                  {label(k)} · <b>{value(k, v)}</b>
                </p>
              ))}
              <button className="primary" onClick={() => commit(draft)}>
                {t("Confirm answers|पुष्टि करें|पुष्टी करा|પુષ્ટિ કરો")}
              </button>
            </div>
          )}
        </>
      )}
      <details>
        <summary>
          {t("Review answers|उत्तर जाँचें|उत्तरे तपासा|જવાબ તપાસો")} ·{" "}
          {Object.keys(f).length}
        </summary>
        {Object.entries(f)
          .filter(([k]) => Object.hasOwn(questions, k))
          .map(([k, v]) => (
            <div className="notice" key={k}>
              {label(k)} · {value(k, v)}
              <button
                onClick={() => {
                  const next = { ...f };
                  delete next[k];
                  save(next);
                  K([]);
                  D({});
                  S("");
                }}
              >
                ×
              </button>
            </div>
          ))}
      </details>
      <div className="row">
        <strong>
          {matched}{" "}
          {t("potential matches|संभावित योजनाएँ|संभाव्य योजना|સંભવિત યોજનાઓ")}
        </strong>
        {!!skip.length && (
          <button onClick={() => K([])}>
            ↺ {t("Skipped|छोड़े गए|वगळलेले|છોડેલા")}
          </button>
        )}
        <button
          disabled={busy}
          className="chip"
          onClick={() => {
            K([]);
            save({
              ...sample(0),
              ...sample(1),
              age: "65",
              bank: "1",
              debit: "1",
              family: "4",
              children: "1",
            });
            D({});
            S("");
            M("");
          }}
        >
          {t("Try a demo family|उदाहरण परिवार|नमुना कुटुंब|ઉદાહરણ પરિવાર")}
        </button>
      </div>
    </section>
  );
}
