import { Narrator, silence } from "./Narrator";
import { questionText } from "../services/prompts";
import { CloudMic } from "./CloudMic";
import { assessment } from "../services/catalog";
import React, { useState } from "react";
import { ArrowRight } from "lucide-react";
import { questions, valid, numeric } from "../services/catalog";
import { api } from "../services/api";
import { type Facts, translate } from "../rules";
import { parse, answer } from "../voice";
export function Interview({
  f,
  save,
  user,
  l,
  skip,
  K,
  go,
}: {
  skip: string[];
  K: (keys: string[]) => void;
  go: (n: number) => void;
  f: Facts;
  save: (f: Facts) => void;
  user: any;
  l: number;
}) {
  const t = translate(l),
    [s, S] = useState(""),
    [msg, M] = useState(""),
    [draft, D] = useState<Facts>({}),
    [busy, B] = useState(false);
  const { needed, complete, matches, manual } = assessment(f, user.extras);
  const [suggested, suggest] = useState("");
  const [guided, guide] = useState(false);
  const [turns, history] = useState<Array<{ question: string; reply: string }>>(
    [],
  );
  const opening = !guided && !Object.keys(f).length;
  const keys = [...Object.keys(f), ...needed];
  const remaining = needed.filter((k) => !skip.includes(k));
  const key = opening
    ? "situation"
    : remaining.includes(suggested)
      ? suggested
      : remaining[0];
  const label = (k: string) => t(questions[k as keyof typeof questions]);
  const title = key
    ? questionText(key, l)
    : !complete
      ? t(
          "Return to skipped questions|छोड़े सवाल पूरे करें|वगळलेले प्रश्न पूर्ण करा|છોડેલા પ્રશ્નો પૂરા કરો",
        )
      : matches.length
        ? t("Let’s check your documents|दस्तावेज़ जाँचें|कागदपत्रे तपासूया|દસ્તાવેજ તપાસો")
        : t(
            "Your screening is complete|नीचे अपने परिणाम देखें|खाली निकाल पहा|નીચે પરિણામ જુઓ",
          );
  const binary = key && !opening && !numeric.includes(key);
  const yes = t("Yes|हाँ|होय|હા"),
    no = t("No|नहीं|नाही|ના");
  const value = (k: string, v: string) =>
    numeric.includes(k) ? v : v === "1" ? yes : no;
  const hint = t(
    "Type a reply or use your microphone|उत्तर लिखें या बोलें|लिहा किंवा बोला|લખો અથવા બોલો",
  );
  function commit(data: Facts) {
    const next = { ...f, ...data };
    if (next.children && next.family && +next.children >= +next.family) {
      M(t("Check dependent count|आश्रितों की संख्या जाँचें|संख्या तपासा|સંખ્યા તપાસો"));
      return;
    }
    history((prev) => [
      ...prev.slice(-3),
      { question: title, reply: s || value(key, data[key]) },
    ]);
    save(next);
    D({});
    S("");
    M("");
  }
  async function review(
    ai = !!user.ai && (!key || opening || answer(s, !!binary) === undefined),
  ) {
    if (!key || busy) return;
    M("");
    B(true);
    try {
      let found: Facts = {};

      if (ai)
        ai = confirm(
          t(
            "Use Gemini to interpret this reply and the remaining question topics? Cancel for local parsing. Omit names and IDs.|Gemini को उत्तर और शेष विषय भेजें?|Gemini ला उत्तर व उरलेले विषय पाठवावेत?|Gemini ને જવાબ અને બાકી વિષયો મોકલવા?",
          ),
        );
      if (ai) {
        const data = await api(
          "assistant",
          { message: s, lang: l, field: key, topics: needed },
          user.token,
        );
        suggest(data.nextTopic || "");
        found = data.facts;
        if (!Object.keys(found).length) guide(true);
        M(data.clarification || "");
      } else {
        if (opening) guide(true);
        found = parse(s);
        const direct = answer(s, !!binary);
        if (direct !== undefined) found[opening ? "age" : key] = direct;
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
      guide(true);
      D(
        Object.fromEntries(
          Object.entries(parse(s)).filter(([k, v]) => valid(k, v)),
        ),
      );
      M(
        t(
          "Use guided input for now.|अभी सीधे उत्तर दें।|सध्या थेट उत्तर द्या.|હમણાં સીધો જવાબ આપો.",
        ),
      );
    } finally {
      B(false);
    }
  }
  return (
    <div className="checkPage">
      <h1>{t("Eligibility check|पात्रता जाँच|पात्रता तपासणी|પાત્રતા તપાસ")}</h1>
      <p className="lead">
        {t(
          "Speak or type in your language. Leave out names, ID numbers and contact details.|परिवार की योजनाएँ खोजने के लिए कुछ सवालों के जवाब दें।|कुटुंबासाठी योजना शोधण्यासाठी प्रश्नांची उत्तरे द्या.|પરિવાર માટે યોજનાઓ શોધવા થોડા જવાબ આપો.",
        )}
      </p>
      <div className="workgrid">
        <section className="panel interview">
          <div className="row">
            <small>
              {opening
                ? t("Start here|शुरू करें|सुरू करा|શરૂ કરો")
                : key
                  ? t("Question|प्रश्न|प्रश्न|પ્રશ્ન") +
                    " " +
                    String(keys.indexOf(key) + 1).padStart(2, "0")
                  : t("Summary|सारांश|सारांश|સારાંશ")}
            </small>
            <Narrator
              l={l}
              field={
                key ||
                (!complete
                  ? "skipped"
                  : matches.length
                    ? "documents"
                    : "complete")
              }
            />
          </div>
          {turns.length > 0 && (
            <details className="why">
              <summary>{t("Conversation|बातचीत|संवाद|વાતચીત")}</summary>
              {turns.map((turn, i) => (
                <p key={i}>
                  {turn.question}
                  <br />
                  <strong>{turn.reply}</strong>
                </p>
              ))}
            </details>
          )}
          <progress
            value={keys.filter((k) => valid(k, f[k])).length}
            max={keys.length}
            aria-label="Progress"
          />
          <div className="bubble" aria-live="polite">
            <h2>{title}</h2>
          </div>
          {key && (
            <>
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
                <CloudMic
                  key={l + key}
                  onStart={silence}
                  l={l}
                  token={user.token}
                  disabled={busy}
                  reply={(v) => {
                    S(v);
                    D({});
                    M("");
                  }}
                />
                <button
                  className="primary"
                  disabled={busy || !s.trim()}
                  onClick={() => review()}
                >
                  {t("Review|जाँचें|तपासा|તપાસો")} <ArrowRight size={16} />
                </button>
              </div>
              <div className="options">
                {" "}
                <button
                  disabled={busy}
                  onClick={() => {
                    if (opening) guide(true);
                    else K([...skip, key]);
                    D({});
                    S("");
                    M("");
                  }}
                >
                  {opening
                    ? t(
                        "Guide me step by step|एक-एक सवाल पूछें|एकेक प्रश्न विचारा|એક એક પ્રશ્ન પૂછો",
                      )
                    : t("Skip for now|अभी छोड़ें|आत्ता वगळा|હમણાં છોડો")}{" "}
                  →
                </button>
              </div>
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
          {complete && manual && (
            <p>Some answers require departmental review.</p>
          )}
          {complete && !!matches.length && (
            <button className="chip" onClick={() => go(1)}>
              {t("Check documents|दस्तावेज़ जाँचें|कागदपत्रे तपासा|દસ્તાવેજ તપાસો")}
            </button>
          )}
          {complete && (
            <button className="primary" onClick={() => go(3)}>
              {t("View schemes|योजनाएँ देखें|योजना पाहा|યોજનાઓ જુઓ")}{" "}
              <ArrowRight size={17} />
            </button>
          )}
          {!!skip.length && (
            <button onClick={() => K([])}>
              ↺{" "}
              {t("Review skipped questions|छोड़े गए सवाल|वगळलेले प्रश्न|છોડેલા પ્રશ્નો")}
            </button>
          )}
        </section>
        <aside className="overview">
          <h3>{t("Your progress|आपकी प्रगति|तुमची प्रगती|તમારી પ્રગતિ")}</h3>
          {complete ? (
            <div className="stats">
              <button onClick={() => go(3)}>
                <strong>{matches.length}</strong>
                {t("Potential matches|संभावित योजनाएँ|संभाव्य योजना|સંભવિત યોજનાઓ")}
                <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <p>
              {Object.keys(f).length}{" "}
              {t(
                "answers confirmed · Finish to see matches|उत्तर मिले · जाँच पूरी करें|उत्तरे मिळाली · तपासणी पूर्ण करा|જવાબો મળ્યા · તપાસ પૂર્ણ કરો",
              )}
            </p>
          )}
          {!!Object.keys(f).length && (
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
                      aria-label={"Remove " + label(k)}
                      onClick={() => {
                        const next = { ...f };
                        delete next[k];
                        history([]);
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
          )}
          {user.token && (
            <button className="link" onClick={() => go(2)}>
              {t("Manage alerts|सूचनाएँ प्रबंधित करें|सूचना व्यवस्थापित करा|સૂચના ગોઠવો")}{" "}
              <ArrowRight size={15} />
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
