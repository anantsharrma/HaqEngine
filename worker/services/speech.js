import { questionText } from "../../src/services/prompts.ts";
import { ensure } from "../errors.js";
import { langs } from "../../src/rules.ts";
import { limit } from "./security.js";

export async function transcribe(db, env, row, b) {
  ensure(env.SARVAM_API_KEY, 503, "Cloud voice unavailable");
  ensure(
    Number.isInteger(b.lang) &&
      langs[b.lang] &&
      ["audio/webm", "audio/mp4", "audio/ogg"].includes(b.mime) &&
      typeof b.audio === "string" &&
      b.audio.length >= 16 &&
      b.audio.length <= 900000 &&
      /^[a-zA-Z0-9+/]+={0,2}$/.test(b.audio) &&
      b.audio.length % 4 === 0,
  );
  limit(db, "speech:" + row.id, 8);
  limit(db, "speech-budget", 250, 86400000);
  const form = new FormData();
  const data = Uint8Array.from(atob(b.audio), (c) => c.charCodeAt(0));
  form.append(
    "file",
    new Blob([data], { type: b.mime }),
    "voice." + b.mime.split("/")[1],
  );
  form.append("model", "saaras:v4");
  form.append("mode", "transcribe");
  form.append("language_code", langs[b.lang]);
  const response = await fetch("https://api.sarvam.ai/speech-to-text", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: { "api-subscription-key": env.SARVAM_API_KEY },
    body: form,
  });
  ensure(response.ok, 503, "Could not transcribe. Try a shorter message.");
  const { transcript } = await response.json();
  ensure(
    typeof transcript === "string" &&
      transcript.trim() &&
      transcript.length <= 500,
    422,
    "Say a shorter reply",
  );
  return { transcript };
}

// Synthesize a public prompt only. Never forward arbitrary text or confirmed values.
export async function readPrompt(db, env, row, { field, lang }) {
  ensure(env.SARVAM_API_KEY, 503);
  ensure(typeof field === "string" && Number.isInteger(lang) && langs[lang]);
  const text = questionText(field, lang);
  ensure(text);
  limit(db, "read:" + row.id, 24);
  limit(db, "read-budget", 600, 86400000);
  const response = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    headers: {
      "api-subscription-key": env.SARVAM_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text,
      language_code: langs[lang],
      model: "bulbul:v3",
      speaker: "shubh",
    }),
  });
  ensure(response.ok, 503);
  const audio = (await response.json()).audios?.[0];
  ensure(
    typeof audio === "string" &&
      audio.length < 1800000 &&
      /^[A-Za-z0-9+/]+=*$/.test(audio),
    503,
  );
  return { audio };
}
