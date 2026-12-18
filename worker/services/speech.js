import { questionText } from "../../src/services/prompts.ts";
import { ensure } from "../errors.js";
import { langs } from "../../src/rules.ts";
import { limit } from "./security.js";
import { offlineSpeech } from "./fallback.js";

export async function transcribe(db, env, row, b) {
  ensure(
    Number.isInteger(b.lang) &&
      langs[b.lang] &&
      ["audio/webm", "audio/mp4", "audio/ogg", "audio/wav"].includes(b.mime) &&
      typeof b.audio === "string" &&
      b.audio.length >= 16 &&
      b.audio.length <= 900000 &&
      /^[a-zA-Z0-9+/]+={0,2}$/.test(b.audio) &&
      b.audio.length % 4 === 0,
  );
  limit(db, "speech:" + row.id, 8);
  limit(db, "speech-budget", 250, 86400000);
  if (!env.SARVAM_API_KEY) return offlineSpeech(b.lang);
  const form = new FormData();
  const data = Uint8Array.from(atob(b.audio), (c) => c.charCodeAt(0));
  form.append(
    "file",
    new Blob([data], { type: b.mime }),
    "voice." + b.mime.split("/")[1],
  );
  form.append("model", "saaras:v4");
  form.append("mode", "transcribe");
  form.append("language_code", "unknown");
  let response;
  try {
    response = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
      headers: { "api-subscription-key": env.SARVAM_API_KEY },
      body: form,
    });
  } catch {
    return offlineSpeech(b.lang);
  }
  if (!response.ok) return offlineSpeech(b.lang);
  let transcript, language_code;
  try {
    ({ transcript, language_code } = await response.json());
  } catch {
    return offlineSpeech(b.lang);
  }
  ensure(
    typeof transcript === "string" && transcript.trim(),
    422,
    "We could not hear that clearly. Please say it again.",
  );
  const detected = langs.indexOf(language_code);
  const lang =
    detected >= 0 && !/^[\p{N}\p{P}\s]+$/u.test(transcript) ? detected : b.lang;
  return { transcript: transcript.trim().slice(0, 500), lang };
}

// Synthesize a public prompt only. Never forward arbitrary text or confirmed values.
export async function readPrompt(db, env, row, { field, lang }) {
  ensure(env.SARVAM_API_KEY, 503);
  ensure(typeof field === "string" && Number.isInteger(lang) && langs[lang]);
  const text = questionText(field, lang);
  ensure(text);
  limit(db, "read:" + row.id, 48);
  return speakFollowup(db, env, text, lang);
}

// Server-generated, sanitized questions only. Never cached or accepted from a text endpoint.
export async function speakFollowup(db, env, text, lang) {
  limit(db, "read-budget", 600, 86400000);
  const response = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    redirect: "manual",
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
  ensure(response.ok, 503, "Voice provider status " + response.status);
  const audio = (await response.json()).audios?.[0];
  ensure(
    typeof audio === "string" &&
      audio.length < 1800000 &&
      /^[A-Za-z0-9+/]+=*$/.test(audio),
    503,
  );
  return { audio };
}

// Only public, allowlisted prompts can be cached. Recordings never enter this table.
export async function audioResponse(db, env, request) {
  const url = new URL(request.url),
    field = url.searchParams.get("field"),
    language = url.searchParams.get("lang");
  ensure(
    typeof field === "string" && language !== null && /^[0-3]$/.test(language),
  );
  const lang = Number(language),
    text = questionText(field, lang);
  ensure(text);
  const cacheKey = "voice-v1:" + lang + ":" + field;
  let data = db.get(cacheKey);
  if (!data || db.get(cacheKey + ":text") !== text) {
    const { audio } = await readPrompt(
      db,
      env,
      { id: "public-" + lang },
      { field, lang },
    );
    db.set(cacheKey, audio);
    db.set(cacheKey + ":text", text);
    data = audio;
  }
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  const headers = {
    "Content-Type": "audio/wav",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=86400",
    "X-Content-Type-Options": "nosniff",
  };
  const range = request.headers.get("Range");
  if (!range) return new Response(bytes, { headers });
  const part = /^bytes=(\d+)-(\d*)$/.exec(range);
  if (!part) return new Response(null, { status: 416 });
  const start = Number(part[1]),
    end = Math.min(
      bytes.length - 1,
      part[2] ? Number(part[2]) : bytes.length - 1,
    );
  if (start > end)
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + bytes.length },
    });
  return new Response(bytes.slice(start, end + 1), {
    status: 206,
    headers: {
      ...headers,
      "Content-Range": "bytes " + start + "-" + end + "/" + bytes.length,
    },
  });
}
