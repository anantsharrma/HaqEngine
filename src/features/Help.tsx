import React, { useState } from "react";
import { CloudMic } from "./CloudMic";
import { api } from "../services/api";
import { translate } from "../rules";

const screens = ["interview", "documents", "alerts", "schemes"];
export function Help({
  tab,
  token,
  ai,
  l,
  go,
}: {
  tab: number;
  token: string;
  ai: boolean;
  l: number;
  go: (n: number) => void;
}) {
  const t = translate(l);
  const [turn, setTurn] = useState({ say: "", audio: "", n: 0 });
  async function reply(message: string, lang = l) {
    try {
      const r = await api(
        token ? "help" : "guest-help",
        {
          message,
          lang,
          voice: true,
          screen: screens[tab] || "interview",
        },
        token,
      );
      setTurn((prev) => ({
        say: r.say || "",
        audio: r.audio || "",
        n: prev.n + 1,
      }));
      const target = screens.indexOf(r.go);
      if (target >= 0) go(target);
    } catch (e) {
      setTurn((prev) => ({
        say: (e as Error).message,
        audio: "",
        n: prev.n + 1,
      }));
    }
  }
  return (
    <CloudMic
      floating
      textEntry
      field="situation"
      custom
      label="Assistant|सहायक|सहाय्यक|સહાયક"
      title={
        turn.say
          ? turn.say + "\u200b".repeat((turn.n % 5) + 1)
          : t(
              "Ask me anything about this page or your schemes.|इस पेज या योजनाओं के बारे में कुछ भी पूछें।|या पानाबद्दल किंवा योजनांबद्दल काहीही विचारा.|આ પેજ કે યોજનાઓ વિશે કંઈપણ પૂછો.",
            )
      }
      message=""
      audioData={turn.audio || undefined}
      ai={ai}
      l={l}
      token={token}
      reply={reply}
      onStart={() => {}}
      disabled={false}
    />
  );
}
