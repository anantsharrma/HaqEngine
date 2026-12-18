import React, { useRef, useEffect, useState } from "react";
import { api } from "../services/api";
import { translate } from "../rules";
import { Mic, X, ArrowUp, Pause, Play } from "lucide-react";
import "./voice.css";
type Props = {
  audioData?: string;
  custom?: boolean;
  field: string;
  title: string;
  message: string;
  ai: boolean;
  l: number;
  token: string;
  reply: (s: string, lang?: number) => void;
  onStart: () => void;
  disabled: boolean;
  floating?: boolean;
  textEntry?: boolean;
  label?: string;
};
export function CloudMic(props: Props) {
  const [open, show] = useState(false);
  const label = translate(props.l)(
    props.label ?? "Voice mode|आवाज़ मोड|आवाज मोड|અવાજ મોડ",
  );
  return (
    <>
      <button
        className={"voiceLaunch" + (props.floating ? " helpFab" : "")}
        aria-label={label}
        disabled={props.disabled}
        onClick={() => {
          props.onStart();
          show(true);
        }}
      >
        <Mic size={21} />
      </button>
      {open && <Session {...props} close={() => show(false)} />}
    </>
  );
}
function Session({
  audioData,
  custom,
  l,
  token,
  reply,
  field,
  title,
  message,
  disabled,
  close,
  ai,
  textEntry,
  label,
}: Props & { close: () => void }) {
  const [typed, setTyped] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const player = useRef<HTMLAudioElement>(null);
  const context = useRef<AudioContext | null>(null);
  const monitor = useRef<number>(0);
  const paused = useRef(false);
  const last = useRef(title);
  function release() {
    clearInterval(monitor.current);
    clearTimeout(timer.current);
    void context.current?.close().catch(() => {});
    context.current = null;
  }
  function halt() {
    release();
    if (player.current) {
      player.current.onended = null;
      player.current.pause();
    }
    const r = active.current;
    if (r) {
      r.onstop = null;
      r.stream.getTracks().forEach((track) => track.stop());
      active.current = null;
    }
  }
  const t = translate(l);
  const [status, set] = useState("idle");
  const [note, setNote] = useState("");
  const [typedFallback, setTypedFallback] = useState(false);
  const active = useRef<MediaRecorder | null>(null),
    live = useRef(true);
  const timer = useRef<number>(0);
  const tries = useRef(0);
  useEffect(() => {
    live.current = true;
    const el = dialog.current!;
    el.showModal();
    return () => {
      live.current = false;
      halt();
      el.close();
    };
  }, []);
  useEffect(() => {
    if (last.current === title) return;
    last.current = title;
    tries.current = 0;
    setNote("");
    if (paused.current) return;
    const audio = player.current!;
    set("speaking");
    if (custom && !audioData && field === "situation") {
      set("idle");
      return;
    }
    audio.src = audioData
      ? "data:audio/wav;base64," + audioData
      : "/api/audio?lang=" + l + "&field=" + encodeURIComponent(field);
    audio.onended = () => {
      if (live.current && !paused.current) void record();
    };
    audio.play().catch(() => {
      if (live.current && !paused.current) set("idle");
    });
  }, [field, title]);
  function detectPause(stream: MediaStream, r: MediaRecorder) {
    try {
      const ctx = (context.current = new AudioContext());
      const meter = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(meter);
      const samples = new Float32Array(meter.fftSize);
      let lastSound = 0,
        voiced = 0;
      monitor.current = window.setInterval(() => {
        meter.getFloatTimeDomainData(samples);
        const energy =
          samples.reduce((sum, x) => sum + x * x, 0) / samples.length;
        if (energy > 0.00032) {
          lastSound = Date.now();
          voiced++;
        }
        if (
          voiced >= 3 &&
          Date.now() - lastSound > 1500 &&
          r.state === "recording"
        )
          r.stop();
      }, 100);
    } catch {
      /* Manual send remains available. */
    }
  }
  async function record() {
    if (!live.current) return;
    if (active.current) {
      if (active.current.state === "recording") active.current.stop();
      return;
    }
    paused.current = false;
    if (player.current) {
      player.current.onended = null;
      player.current.pause();
    }
    set("working");
    window.speechSynthesis?.cancel();
    let stream: MediaStream | undefined;
    try {
      const mimeType = ["audio/webm", "audio/mp4", "audio/ogg"].find((m) =>
        MediaRecorder.isTypeSupported(m),
      );
      if (!mimeType) throw Error();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!live.current) {
        stream.getTracks().forEach((x) => x.stop());
        return;
      }
      const r = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: 32000,
      });
      const chunks: Blob[] = [];
      active.current = r;
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = async () => {
        release();
        r.stream.getTracks().forEach((x) => x.stop());
        active.current = null;
        if (!live.current) return;
        set("working");
        try {
          const blob = new Blob(chunks);
          if (blob.size > 675000 || !blob.size) throw Error();
          const audio = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = reject;
            reader.onload = () => resolve(String(reader.result).split(",")[1]);
            reader.readAsDataURL(blob);
          });
          if (!live.current) return;
          const result = await api(
            token ? "speech" : "guest-speech",
            { audio, mime: mimeType, lang: l },
            token,
          );
          if (live.current && result.fallback) {
            setTypedFallback(true);
            setNote(
              t(
                "Voice service is unavailable. Type your answer below.|आवाज़ सेवा उपलब्ध नहीं है। नीचे उत्तर लिखें।|आवाज सेवा उपलब्ध नाही. खाली उत्तर लिहा.|અવાજ સેવા ઉપલબ્ધ નથી. નીચે જવાબ લખો.",
              ),
            );
            set("idle");
          } else if (live.current) {
            reply(result.transcript, result.lang);
            setNote("");
            tries.current = 0;
            set("idle");
          }
        } catch (e) {
          if (!live.current || paused.current) return;
          setTypedFallback(true);
          if ((e as { code?: number })?.code === 429) {
            setNote(
              t(
                "Voice limit reached. Type your answer or try later.|सीमा पूरी हुई। उत्तर लिखें।|मर्यादा संपली. उत्तर लिहा.|મર્યાદા પૂરી. જવાબ લખો.",
              ),
            );
            set("idle");
            return;
          }
          const unheard = (e as { code?: number })?.code === 422;
          setNote(
            unheard
              ? t(
                  "I could not hear that clearly. Please say it again.|वह साफ़ सुनाई नहीं दिया। दोबारा बोलें।|ते स्पष्ट ऐकिवले नाही. पुन्हा बोला.|એ ચોખ્ખું સંભળાયું નહીં. ફરી બોલો.",
                )
              : "",
          );
          if (unheard && tries.current++ < 1) {
            setTypedFallback(false);
            void record();
            return;
          }
          set("failed");
        }
      };
      r.start();
      detectPause(stream, r);
      set("recording");
      timer.current = window.setTimeout(() => {
        if (r.state === "recording") r.stop();
      }, 25000);
    } catch {
      stream?.getTracks().forEach((x) => x.stop());
      active.current = null;
      set("failed");
    }
  }
  const recording = status === "recording";
  const working = disabled || status === "working";
  const start = t("Start speaking|बोलें|बोला|બોલો");
  const send = t("Send answer|उत्तर भेजें|उत्तर पाठवा|જવાબ મોકલો");
  const heading = t(label ?? "Voice mode|आवाज़ मोड|आवाज मोड|અવાજ મોડ");
  return (
    <dialog
      className="voiceRoom"
      ref={dialog}
      aria-label={heading}
      onCancel={close}
    >
      <audio ref={player} />
      <header>
        <strong>{heading}</strong>
        <button
          aria-label={t("End voice mode|बंद करें|बंद करा|બંધ કરો")}
          onClick={close}
        >
          <X />
        </button>
      </header>
      <div className="voiceBody">
        <div className="voiceOrb" data-phase={working ? "thinking" : status} />
        <p role="status">
          {working
            ? t("Thinking…|सोच रहे हैं…|विचार सुरू…|વિચારી રહ્યા છીએ…")
            : recording
              ? t("Listening…|सुन रहे हैं…|ऐकत आहे…|સાંભળીએ છીએ…")
              : status === "speaking"
                ? t("Speaking…|बोल रहे हैं…|बोलत आहे…|બોલી રહ્યા છીએ…")
                : status === "failed"
                  ? t(
                      "Check microphone or connection and try again|फिर प्रयास करें|पुन्हा प्रयत्न करा|ફરી પ્રયાસ કરો",
                    )
                  : start}
        </p>
        <h2>{title}</h2>
        {message && <p>{message}</p>}
        {note && <p className="voiceNote">{note}</p>}
        {(textEntry || typedFallback) && (
          <form
            className="voiceType"
            onSubmit={(e) => {
              e.preventDefault();
              const value = typed.trim();
              if (!value) return;
              setTyped("");
              if (!working) void reply(value, l);
            }}
          >
            <input
              type="text"
              value={typed}
              maxLength={400}
              aria-label={t("Type a question|प्रश्न लिखें|प्रश्न लिहा|પ્રશ્ન લખો")}
              placeholder={t("Type a question|प्रश्न लिखें|प्रश्न लिहा|પ્રશ્ન લખો")}
              onChange={(e) => setTyped(e.target.value)}
            />
            <button type="submit" disabled={working || !typed.trim()}>
              <ArrowUp />
            </button>
          </form>
        )}
      </div>
      <footer>
        <p>
          {t(
            "Tap the mic once. Pause to send each reply. Listening resumes after each question.|माइक दबाएँ। रुकने पर उत्तर जाएगा। हर सवाल के बाद माइक फिर चालू होगा।|माइक दाबा. थांबल्यावर उत्तर पाठवले जाईल. प्रत्येक प्रश्नानंतर माइक पुन्हा सुरू होईल.|માઇક દબાવો. અટકતાં જવાબ મોકલાશે. દરેક પ્રશ્ન પછી માઇક ફરી ચાલુ થશે.",
          )}
        </p>
        <div>
          <button
            className="voiceLaunch"
            aria-label={recording ? send : start}
            disabled={working}
            onClick={record}
          >
            {recording ? <ArrowUp /> : status === "paused" ? <Play /> : <Mic />}
          </button>
          {(recording || status === "speaking") && (
            <button
              aria-label={t("Pause voice mode|रोकें|थांबा|રોકો")}
              onClick={() => {
                paused.current = true;
                halt();
                set("paused");
              }}
            >
              <Pause />
            </button>
          )}
        </div>
        <small>
          {t(
            "Cloud transcription · 25 seconds per reply. Leave out names and IDs.|क्लाउड में आवाज़ से पाठ · 25 सेकंड। नाम और आईडी न बोलें।|क्लाउड लिप्यंतरण · २५ सेकंद. नाव किंवा ओळख क्रमांक नको.|ક્લાઉડ લિપ્યંતરણ · ૨૫ સેકન્ડ. નામ અને ઓળખ નંબર ન કહો.",
          )}
        </small>
        <details>
          <summary>{t("Privacy|गोपनीयता|गोपनीयता|ગોપનીયતા")}</summary>
          {t(
            "Audio is sent to Sarvam for transcription.|आवाज़ सर्वम को भेजी जाती है।|आवाज सर्वमकडे पाठवला जातो.|અવાજ સર્વમને મોકલાય છે.",
          )}{" "}
          {ai &&
            t(
              "Gemini interprets free-form answers.|Gemini उत्तर समझता है।|Gemini उत्तर समजते.|Gemini જવાબ સમજે છે.",
            )}
        </details>
      </footer>
    </dialog>
  );
}
