// Opt-in production smoke check. Only synthetic text/audio, no accounts or real documents.
const headers = { "api-subscription-key": process.env.SARVAM_API_KEY };
async function request(url, headers, body) {
  const r = await fetch(url, {
    method: "POST",
    headers,
    body,
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) throw Error("HTTP " + r.status);
  return r.json();
}
async function probe(name, run) {
  try {
    await run();
    console.log(name + " synthetic check passed");
  } catch (e) {
    console.log(
      "::warning::" +
        name +
        " synthetic check failed " +
        (/^HTTP \d+$/.test(e.message) ? e.message : "unexpected response"),
    );
  }
}
await probe("Sarvam", async () => {
  if (!headers["api-subscription-key"]) throw Error();
  const sample = await request(
    "https://api.sarvam.ai/text-to-speech",
    { ...headers, "Content-Type": "application/json" },
    JSON.stringify({
      model: "bulbul:v3",
      speaker: "shubh",
      language_code: "hi-IN",
      text: "मुझे सरकारी योजनाओं के बारे में जानकारी चाहिए।",
    }),
  );
  const form = new FormData();
  form.append(
    "file",
    new Blob([Buffer.from(sample.audios[0], "base64")], { type: "audio/wav" }),
    "test.wav",
  );
  form.append("model", "saaras:v4");
  form.append("mode", "transcribe");
  form.append("language_code", "hi-IN");
  const result = await request(
    "https://api.sarvam.ai/speech-to-text",
    headers,
    form,
  );
  if (!/सरकारी|योजना/.test(result.transcript)) throw Error();
});
await probe("Gemini", async () => {
  const response = await request(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",
    {
      "x-goog-api-key": process.env.GEMINI_API_KEY,
      "Content-Type": "application/json",
    },
    JSON.stringify({
      contents: [
        {
          parts: [
            {
              text: "Return JSON with the age as a string for this fictional example. I am forty years old.",
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0,
      },
    }),
  );
  const parts = response.candidates[0].content.parts;
  if (
    String(
      JSON.parse(
        parts
          .filter((x) => !x.thought)
          .map((x) => x.text)
          .join(""),
      ).age,
    ) !== "40"
  )
    throw Error();
});
