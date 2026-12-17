import React, { useRef, useEffect, useState } from "react";
import { api } from "../services/api";
import { translate } from "../rules";
export function CloudMic({
  l,
  token,
  reply,
  onStart,
  disabled = false,
}: {
  onStart: () => void;
  disabled?: boolean;
  l: number;
  token: string;
  reply: (s: string) => void;
}) {
  const t = translate(l);
  const [status, set] = useState("idle");
  const active = useRef<MediaRecorder | null>(null),
    live = useRef(true);
  const timer = useRef<number>(0);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      clearTimeout(timer.current);
      const r = active.current;
      if (r) {
        r.onstop = null;
        r.stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);
  async function record() {
    if (active.current) {
      if (active.current.state === "recording") active.current.stop();
      return;
    }
    if (
      !confirm(
        t(
          "Send up to 25 seconds of voice to Sarvam AI for transcription? Do not say names, contact details or IDs.|आवाज़ सर्वम को भेजें? निजी पहचान न बोलें।|आवाज सर्वमला पाठवावा? वैयक्तिक माहिती सांगू नका.|અવાજ સર્વમને મોકલવો? ઓળખની માહિતી ન આપો.",
        ),
      )
    )
      return;
    onStart();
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
        clearTimeout(timer.current);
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
          if (live.current) {
            reply(result.transcript);
            set("idle");
          }
        } catch {
          set("failed");
        }
      };
      r.start();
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
  return (
    <button
      type="button"
      className="chip"
      disabled={(disabled && status !== "recording") || status === "working"}
      onClick={record}
    >
      {status === "working"
        ? "…"
        : status === "recording"
          ? t("Stop recording|रोकें|थांबा|બંધ કરો")
          : status === "failed"
            ? t(
                "Voice unavailable · retry|फिर कोशिश करें|पुन्हा प्रयत्न करा|ફરી પ્રયાસ કરો",
              )
            : t("Sarvam voice|सर्वम आवाज़|सर्वम आवाज|સર્વમ અવાજ")}
    </button>
  );
}
