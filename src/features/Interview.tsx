import { jaipurUrl } from "../services/catalog";
import { asksJaipurBus } from "./JaipurBus";
import { digits } from "../services/vernacular";
import { profileValue } from "../services/profile";
import { ProfileFields } from "./ProfileFields";
import { Narrator, silence } from "./Narrator";
import { questionText } from "../services/prompts";
import { CloudMic } from "./CloudMic";
import { assessment, validFocus, screen } from "../services/catalog";
import React, { useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { questions, valid, numeric } from "../services/catalog";
import { api } from "../services/api";
import { type Facts, translate } from "../rules";
import { parse, answer } from "../voice";
export type Conversation = {
  needs?: string[];
  gaps?: string[];
  ask?: string;
  audio?: string;
  topic?: string;
  lang?: number;
  clarify?: boolean;
  outside?: boolean;
  search?: Array<{ title: string; url: string }>;
};
export function Interview({
  chat,
  setChat,
  f: confirmed,
  pending,
  stage,
  save,
  user,
  l: interfaceLang,
  skip,
  K,
  go,
}: {
  chat: Conversation;
  setChat: (c: Conversation) => void;
  skip: string[];
  K: (keys: string[]) => void;
  go: (n: number) => void;
  pending: Facts | null;
  stage: (x: Facts | null) => void;
  f: Facts;
  save: (f: Facts) => void;
  user: any;
  l: number;
}) {
  const [voiceLang, setVoiceLang] = useState<number>();
  React.useEffect(() => setVoiceLang(undefined), [interfaceLang]);
  const l = voiceLang ?? interfaceLang;
  const f = pending ?? confirmed;
  const t = translate(l),
    [s, S] = useState(""),
    [msg, M] = useState(""),
    [local, setLocal] = useState(false),
    [busy, B] = useState(false);
  const {
    needed: all,
    complete: ready,
    matches,
    suggestions,
    manual,
  } = assessment(f, user.extras);
  const needed = all.filter((k) =>
    ["age", "woman", "bank", "informal", "postMatric", "solar", "lpg"].includes(
      k,
    ),
  );
  const complete = ready && (!pending || !needed.length);
  const [suggested, suggest] = useState("");
  const [guided, guide] = useState(false);
  const askedRef = useRef<string[]>([]);
  const [turns, history] = useState<Array<{ question: string; reply: string }>>(
    [],
  );
  const opening =
    !!chat.clarify || !!chat.outside || (!guided && !Object.keys(f).length);
  const keys = [...Object.keys(f).filter((k) => !k.startsWith("_")), ...needed];
  const remaining = needed.filter((k) => !skip.includes(k));
  const key =
    complete && !pending
      ? undefined
      : opening
        ? "situation"
        : remaining.includes(suggested)
          ? suggested
          : remaining[0];
  const label = (k: string) => t(questions[k as keyof typeof questions]);
  const dynamic =
    chat.lang === l &&
    (chat.clarify || chat.outside || chat.topic === key) &&
    chat.ask;
  const audio = dynamic ? chat.audio : undefined;
  const title =
    dynamic ||
    (key
      ? questionText(key, l)
      : !complete
        ? t(
            "Return to skipped questions|छोड़े सवाल पूरे करें|वगळलेले प्रश्न पूर्ण करा|છોડેલા પ્રશ્નો પૂરા કરો",
          )
        : matches.length
          ? t(
              "Let’s check your documents|दस्तावेज़ जाँचें|कागदपत्रे तपासूया|દસ્તાવેજ તપાસો",
            )
          : suggestions.length
            ? t(
                "Open a scheme to finish checking eligibility|पात्रता की जाँच पूरी करने के लिए योजना खोलें|पात्रता तपासण्यासाठी योजना उघडा|પાત્રતા તપાસવા યોજના ખોલો",
              )
            : t(
                "Your screening is complete|नीचे अपने परिणाम देखें|खाली निकाल पहा|નીચે પરિણામ જુઓ",
              ));
  const binary = key && !opening && !numeric.includes(key);
  const yes = t("Yes|हाँ|होय|હા"),
    no = t("No|नहीं|नाही|ના");
  const value = (k: string, v: string) =>
    numeric.includes(k) ? v : v === "1" ? yes : no;
  const hint = t(
    "Type a reply or use your microphone|उत्तर लिखें या बोलें|लिहा किंवा बोला|લખો અથવા બોલો",
  );
  function commit(
    data: Facts,
    raw = s,
    conversation: Conversation = { needs: chat.needs, gaps: chat.gaps },
    broad = false,
  ) {
    const next: Facts = { ...f, ...data, _discovery: "1" };
    if (broad) delete next._focus;
    if (key && !opening)
      askedRef.current = [...new Set([...askedRef.current, key])];
    if (next.children && next.family && +next.children >= +next.family) {
      M(t("Check dependent count|आश्रितों की संख्या जाँचें|संख्या तपासा|સંખ્યા તપાસો"));
      return;
    }

    history((prev) => [
      ...prev.slice(-3),
      { question: title, reply: raw || (key ? value(key, data[key]) : "") },
    ]);
    setChat(conversation);
    stage(next);

    S("");
    M("");
  }
  async function review(raw = s, responseLang = l) {
    if (!key || busy || !raw.trim()) return;
    M("");
    B(true);
    const direct = answer(raw, !!binary);
    const ai = user.ai && !local && (opening || direct === undefined);
    const basic = () => {
      const facts = parse(raw);
      if (!opening && direct !== undefined) facts[key] = direct;
      else if (opening && /^\d{1,3}$/.test(raw.trim())) facts.age = raw.trim();
      return facts;
    };
    const bus = asksJaipurBus(raw);
    let found: Facts = {};
    let chatNext: Conversation = { needs: chat.needs, gaps: chat.gaps };
    let broad = false;
    try {
      if (ai) {
        const data = await api(
          user.token ? "assistant" : "guest-assistant",
          {
            message: raw,
            lang: responseLang,
            field: key,
            topics: needed,
            focus: f._focus,
            known: Object.keys(f).filter((k) => !k.startsWith("_")),
            previousQuestion: title,
            context: chat.needs,
            asked: askedRef.current,
            voice: true,
          },
          user.token,
        );
        found = { ...data.facts };
        if (bus || data.targets?.includes(jaipurUrl)) {
          const targets = [jaipurUrl, ...(data.targets || [])].filter((url) =>
            validFocus(url, user.extras),
          );
          data.targets = [...new Set(targets)].slice(0, 12);
          data.scope = "focused";
          data.question = "";
          data.uncovered = [];
          data.search = [];
          data.needs = [];
        }
        const focus = data.targets?.join("|");
        if (data.scope === "focused" && validFocus(focus, user.extras))
          found._focus = focus;
        broad = data.scope === "general" && !!f._focus;
        const outside =
          data.scope === "uncovered" ||
          (data.scope === "focused" && !found._focus);
        const clarify = data.scope === "clarify" && !!data.question;
        chatNext = {
          needs: data.needs?.length ? data.needs : chat.needs,
          gaps: data.uncovered,
          ask: data.question,
          topic: data.nextTopic,
          lang: responseLang,
          audio: data.audio?.audio,
          clarify,
          outside,
        };
        suggest(data.nextTopic || "");

        if (data.search?.length)
          chatNext = { ...chatNext, search: data.search };
        if (clarify || outside) {
          commit(found, raw, chatNext);
          return;
        }
        if (!Object.keys(found).length) guide(true);
      } else found = bus ? { ...basic(), _focus: jaipurUrl } : basic();
    } catch (e) {
      if ((e as { code?: number })?.code === 400) {
        S(raw);
        M(
          t(
            "Remove IDs, contact details and links before sending.|आईडी और संपर्क विवरण हटाएँ।|ओळख व संपर्क माहिती काढा.|ઓળખ અને સંપર્ક વિગતો દૂર કરો.",
          ),
        );
        return;
      }
      found = bus ? { ...basic(), _focus: jaipurUrl } : basic();
      if (!Object.keys(found).length) {
        S(raw);
        M(
          t(
            "AI is unavailable. Your reply is here. Retry or use guided questions.|फिर प्रयास करें या निर्देशित प्रश्न चुनें।|पुन्हा प्रयत्न करा.|ફરી પ્રયાસ કરો.",
          ),
        );
        return;
      }
    } finally {
      B(false);
    }
    const facts = Object.fromEntries(
      Object.entries(found).filter(([k, v]) =>
        k === "_focus"
          ? validFocus(v, user.extras)
          : valid(k, v) || profileValue(k, v),
      ),
    );
    if (Object.keys(facts).length) commit(facts, raw, chatNext, broad);
    else {
      S(raw);
      if (opening) guide(true);
      M(
        (prev) =>
          prev ||
          t(
            "Please rephrase, type or skip.|दोबारा बोलें या लिखें।|पुन्हा बोला किंवा लिहा.|ફરી બોલો અથવા લખો.",
          ),
      );
    }
  }
  if (
    (complete || (pending?._discovery === "1" && needed.length === 0)) &&
    pending &&
    !opening
  )
    return (
      <>
        <FinalReview
          extras={user.extras}
          facts={pending}
          chat={chat}
          t={t}
          onSave={(next) => {
            setChat({});
            save(next);
            stage(null);
            K([]);
          }}
          onChange={(next) => {
            stage(next);
            K([]);
          }}
        />
      </>
    );
  return (
    <div className="checkPage">
      <h1>{t("Eligibility check|पात्रता जाँच|पात्रता तपासणी|પાત્રતા તપાસ")}</h1>
      <p className="lead">
        {t(
          "Speak or type in your language. Leave out names, ID numbers and contact details.|बोलें या लिखें। नाम, पहचान संख्या और संपर्क जानकारी न दें।|बोला किंवा लिहा. नाव, ओळख क्रमांक आणि संपर्क तपशील देऊ नका.|બોલો અથવા લખો. નામ, ઓળખ નંબર અને સંપર્કની વિગતો આપશો નહીં.",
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
              custom={dynamic || undefined}
              audioData={audio}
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
          {busy && (
            <div className="skeleton" role="status" aria-label="Thinking">
              <div className="shimmer line" />
              <div className="shimmer line short" />
            </div>
          )}
          {(chat.outside || !!chat.gaps?.length) && (
            <p role="status">
              {t(
                "Some needs have no reviewed scheme here yet.|कुछ ज़रूरतों के लिए अभी सत्यापित योजना नहीं है।|काही गरजांसाठी पडताळलेली योजना नाही.|અમુક જરૂરિયાતો માટે ચકાસેલી યોજના નથી.",
              )}{" "}
              {chat.gaps?.join(" · ")}{" "}
              <a
                href="https://www.myscheme.gov.in/"
                target="_blank"
                rel="noreferrer"
              >
                myScheme ↗
              </a>
            </p>
          )}
          {!!chat.search?.length && (
            <div className="webMatches" role="list">
              <strong>
                {t(
                  "From official directories|सरकारी डायरेक्टरी से|अधिकृत निर्देशिकेतून|સત્તાવાર ડિરેક્ટરીમાંથી",
                )}
              </strong>
              {chat.search.map((r) => (
                <a
                  role="listitem"
                  key={r.url}
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {r.title || r.url} ↗
                </a>
              ))}
            </div>
          )}
          {key && (
            <>
              <div className="row">
                {binary &&
                  [yes, no].map((x, i) => (
                    <button
                      className="chip binaryAnswer"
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
                    S(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && s) review();
                  }}
                />
                <CloudMic
                  key={interfaceLang}
                  field={key}
                  audioData={audio}
                  custom={!!dynamic}
                  title={title}
                  message={msg}
                  ai={!!user.ai && !local}
                  onStart={silence}
                  l={l}
                  token={user.token}
                  disabled={busy}
                  reply={(v, detected) => {
                    const lang =
                      typeof detected === "number" &&
                      [0, 1, 2, 3].includes(detected)
                        ? detected
                        : l;
                    S(v);
                    setVoiceLang(lang);
                    void review(v, lang);
                  }}
                />
                <button
                  className="primary"
                  disabled={busy || !s.trim()}
                  onClick={() => review()}
                >
                  {t("Send|भेजें|पाठवा|મોકલો")} <ArrowRight size={16} />
                </button>
              </div>
              <div className="options">
                {" "}
                <button
                  disabled={busy}
                  onClick={() => {
                    setChat({ needs: chat.needs, gaps: chat.gaps });
                    if (opening) {
                      guide(true);
                      if (f._focus) {
                        const all = { ...f };
                        delete all._focus;
                        stage(all);
                      }
                    } else K([...skip, key]);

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
              {user.ai && (
                <label className="cloudChoice">
                  <input
                    type="checkbox"
                    checked={!local}
                    onChange={(e) => setLocal(!e.target.checked)}
                  />
                  {t(
                    "Use cloud AI for free-text replies|उत्तर समझने के लिए क्लाउड AI|उत्तरांसाठी क्लाउड AI|જવાબ માટે ક્લાઉડ AI",
                  )}
                </label>
              )}
            </>
          )}
          {complete && !opening && (
            <button
              className="chip"
              onClick={() => stage({ ...f, _discovery: "1" })}
            >
              {t("Edit profile|प्रोफ़ाइल बदलें|प्रोफाइल बदला|પ્રોફાઇલ બદલો")}
            </button>
          )}
          {!opening && complete && manual && (
            <p>Some answers require departmental review.</p>
          )}
          {!opening && complete && !!matches.length && (
            <button className="chip" onClick={() => go(1)}>
              {t("Check documents|दस्तावेज़ जाँचें|कागदपत्रे तपासा|દસ્તાવેજ તપાસો")}
            </button>
          )}
          {!opening && complete && (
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
          {f._focus && (
            <button
              className="chip"
              onClick={() => {
                const all = { ...f };
                delete all._focus;
                stage(all);
                setChat({});
                guide(true);
                K([]);
              }}
            >
              {t(
                "Check all schemes|सभी योजनाएँ जाँचें|सर्व योजना तपासा|બધી યોજનાઓ તપાસો",
              )}
            </button>
          )}
          <h2>{t("Your progress|आपकी प्रगति|तुमची प्रगती|તમારી પ્રગતિ")}</h2>
          {opening ? (
            <ol className="journey">
              <li aria-current="step">
                {t(
                  "Describe your situation|अपनी स्थिति बताएँ|तुमची परिस्थिती सांगा|તમારી સ્થિતિ જણાવો",
                )}
              </li>
              <li>
                {t("Review your answers|उत्तर जाँचें|उत्तरे तपासा|જવાબો તપાસો")}
              </li>
              <li>
                {t(
                  "Explore matching schemes|संबंधित योजनाएँ देखें|संबंधित योजना पहा|સંબંધિત યોજનાઓ જુઓ",
                )}
              </li>
            </ol>
          ) : null}
          {!opening && complete ? (
            <div className="stats">
              <button onClick={() => go(3)}>
                <strong>{matches.length + suggestions.length}</strong>
                {t("Schemes to check|संभावित योजनाएँ|संभाव्य योजना|સંભવિત યોજનાઓ")}
                <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <p>
              {!opening && (
                <>
                  {Object.keys(f).filter((k) => !k.startsWith("_")).length}{" "}
                  {t(
                    "answers collected · Finish to see matches|उत्तर मिले · जाँच पूरी करें|उत्तरे मिळाली · तपासणी पूर्ण करा|જવાબો મળ્યા · તપાસ પૂર્ણ કરો",
                  )}
                </>
              )}
            </p>
          )}
          {!pending && !!Object.keys(f).length && (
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
                        stage(next);
                        K([]);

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

function FinalReview({
  chat,
  facts,
  t,
  onSave,
  onChange,
  extras,
}: {
  chat: Conversation;
  extras: Parameters<typeof assessment>[1];
  facts: Facts;
  t: (s: string) => string;
  onSave: (f: Facts) => void;
  onChange: (f: Facts) => void;
}) {
  const [edits, edit] = useState(facts);
  const ok =
    Object.entries(edits).every(([k, v]) =>
      k === "_focus"
        ? validFocus(v, extras)
        : valid(k, v) || profileValue(k, v),
    ) && !(edits.family && edits.children && +edits.children >= +edits.family);
  return (
    <section className="panel finalReview">
      <h1>{t("Review your answers|अपने उत्तर जाँचें|उत्तरे तपासा|જવાબ તપાસો")}</h1>
      {chat.needs?.map((need) => (
        <p key={need}>{need}</p>
      ))}
      {!!chat.gaps?.length && (
        <p>
          {t(
            "No reviewed match yet|अभी सत्यापित योजना नहीं|अद्याप पडताळलेली योजना नाही|હજુ ચકાસેલી યોજના નથી",
          )}{" "}
          · {chat.gaps.join(" · ")}{" "}
          <a
            href="https://www.myscheme.gov.in/"
            rel="noreferrer"
            target="_blank"
          >
            myScheme ↗
          </a>
        </p>
      )}
      {edits._focus && (
        <>
          <p>
            {screen({}, extras)
              .filter((r) => edits._focus.split("|").includes(r.url))
              .map((r) => t(r.title))
              .join(" · ")}
          </p>
          <button
            className="chip"
            onClick={() => {
              const all = { ...edits };
              delete all._focus;
              onChange(all);
            }}
          >
            {t(
              "Check all schemes|सभी योजनाएँ जाँचें|सर्व योजना तपासा|બધી યોજનાઓ તપાસો",
            )}
          </button>
        </>
      )}
      {Object.entries(edits)
        .filter(([k]) => k in facts)
        .filter(([k]) => !k.startsWith("_"))
        .map(([k, v]) => (
          <label key={k}>
            {t(questions[k as keyof typeof questions])}
            {numeric.includes(k) ? (
              <input
                inputMode="decimal"
                value={v}
                onChange={(e) =>
                  edit({ ...edits, [k]: digits(e.target.value) })
                }
              />
            ) : (
              <select
                value={v}
                onChange={(e) => edit({ ...edits, [k]: e.target.value })}
              >
                <option value="1">{t("Yes|हाँ|होय|હા")}</option>
                <option value="0">{t("No|नहीं|नाही|ના")}</option>
              </select>
            )}
          </label>
        ))}
      <ProfileFields initial={facts} facts={edits} change={edit} t={t} />
      {!ok && (
        <p role="alert">
          {t(
            "Check numbers, household size and profile fields. Use place names without numbers.|संख्या जाँचें|संख्या तपासा|સંખ્યા તપાસો",
          )}
        </p>
      )}
      <button
        className="primary"
        disabled={!ok}
        onClick={() =>
          assessment(edits, extras).complete ? onSave(edits) : onChange(edits)
        }
      >
        {t("Confirm answers|पुष्टि करें|पुष्टी करा|પુષ્ટિ કરો")}
      </button>
    </section>
  );
}
