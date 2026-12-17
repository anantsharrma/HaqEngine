import React, { useEffect, useRef, useState } from "react";
import { Volume2, Square } from "lucide-react";
import { questionText } from "../services/prompts";
import { langs, translate } from "../rules";
import { speak } from "../voice";

let stopCurrent: ((resume?: boolean) => void) | undefined;
export function silence() {
  stopCurrent?.(false);
  window.speechSynthesis?.cancel();
}

// Reuse one media element across turns so an explicit tap authorizes playback.
export function Narrator({
  custom,
  audioData,
  field,
  l,
  compact = false,
}: {
  custom?: string;
  audioData?: string;
  field: string;
  l: number;
  compact?: boolean;
}) {
  const t = translate(l);
  const player = useRef<HTMLAudioElement | null>(null);
  const running = useRef(false);
  const owner = useRef<() => void>(undefined);
  const generation = useRef(0);
  const [state, set] = useState<
    "idle" | "loading" | "playing" | "retry" | "local"
  >("idle");
  function stop(resume = false) {
    generation.current++;
    running.current = resume && !compact;
    if (player.current) {
      player.current.onerror = null;
      player.current.pause();
    }
    if (stopCurrent === owner.current) {
      stopCurrent = undefined;
      window.speechSynthesis?.cancel();
    }
    set("idle");
  }
  function start() {
    stopCurrent?.();
    window.speechSynthesis?.cancel();
    const n = ++generation.current;
    owner.current = stop;
    stopCurrent = stop;
    running.current = true;
    const audio = (player.current ??= new Audio());
    set("loading");
    const fail = (reason?: any) => {
      if (n !== generation.current) return;
      generation.current++;
      audio.pause();
      running.current = false;
      if (
        reason?.name !== "NotAllowedError" &&
        speak(custom || questionText(field, l), langs[l])
      )
        set("local");
      else set("retry");
    };
    audio.onerror = fail;
    audio.onplaying = () => {
      if (n === generation.current) set("playing");
    };
    audio.onended = () => {
      if (n === generation.current) {
        set("idle");
        if (compact) stop();
      }
    };
    if (custom && !audioData) {
      fail();
      return;
    }
    audio.src = audioData
      ? "data:audio/wav;base64," + audioData
      : "/api/audio?lang=" + l + "&field=" + encodeURIComponent(field);
    audio.play().catch(fail);
  }
  useEffect(() => {
    if (running.current) start();
    else set("idle");
  }, [field, l, custom]);
  useEffect(
    () => () => {
      generation.current++;
      running.current = false;
      if (player.current) {
        player.current.pause();
        player.current.onerror = null;
      }
      if (stopCurrent === owner.current) {
        stopCurrent = undefined;
        window.speechSynthesis?.cancel();
      }
    },
    [],
  );
  const active = state === "playing" || state === "loading";
  const label =
    state === "retry"
      ? t("Tap to retry audio|फिर सुनें|पुन्हा ऐका|ફરી સાંભળો")
      : state === "loading"
        ? t("Loading…|लोड हो रहा है…|लोड होत आहे…|લોડ થાય છે…")
        : active
          ? t("Stop|रोकें|थांबा|બંધ કરો")
          : state === "idle" && !running.current
            ? t("Read aloud|सुनें|ऐका|સાંભળો")
            : t("Replay|फिर सुनें|पुन्हा ऐका|ફરી સાંભળો");
  return (
    <button
      type="button"
      className={compact ? "" : "chip"}
      title={label}
      aria-label={label}
      onClick={() => (active ? stop() : start())}
    >
      {active ? <Square size={16} /> : <Volume2 size={17} />}
      {!compact && label}
    </button>
  );
}
