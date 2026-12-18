// Opt-in production smoke check. Only synthetic text/audio, no accounts or real documents.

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
const base = "https://haqengine.anantsharrmaa.workers.dev";
async function coverage() {
  const result = await request(
    base + "/api/coverage",
    { "Content-Type": "application/json" },
    "{}",
  );
  for (const source of result.sources.filter((s) => s.failed))
    console.log("Unavailable source", new URL(source.url).hostname);
  console.log(
    "Source snapshot",
    result.sources.length,
    "tracked",
    result.sources.filter((x) => x.checked && !x.failed).length,
    "checked",
    result.sources.filter((x) => x.failed).length,
    "unavailable",
    result.count,
    "candidates",
  );
}
await probe("Email configuration", async () => {
  const res = await request(
    base + "/api/email/status",
    { "Content-Type": "application/json" },
    "{}",
  );
  if (res.enabled !== true) throw Error("Email unavailable");
});
await probe("Coverage endpoint", coverage);
for (const [lang, code] of ["en-IN", "hi-IN", "mr-IN", "gu-IN"].entries()) {
  await probe("Sarvam " + code, async () => {
    for (const field of ["situation", "age", "bank"]) {
      const url = base + "/api/audio?lang=" + lang + "&field=" + field;
      const response = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.timeout(24000),
      });
      if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        if (/^Voice provider status [0-9]{3}$/.test(detail.error))
          console.log(detail.error);
        throw Error("HTTP " + response.status);
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length < 1000 || bytes.toString("ascii", 0, 4) !== "RIFF")
        throw Error();
      if (field === "age") {
        const result = await request(
          base + "/api/guest-speech",
          { "Content-Type": "application/json" },
          JSON.stringify({
            lang,
            mime: "audio/wav",
            audio: bytes.toString("base64"),
          }),
        );
        if (!result.transcript?.trim()) throw Error();
      }
    }
  });
}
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
await probe("Source refresh", coverage);

await probe("Adaptive clarification", async () => {
  const ask = (message, context = [], previousQuestion = "") =>
    request(
      base + "/api/guest-assistant",
      { "Content-Type": "application/json" },
      JSON.stringify({
        message,
        lang: 1,
        field: "situation",
        voice: true,
        topics: ["lpg", "woman", "age", "bank"],
        context,
        previousQuestion,
      }),
    );
  const first = await ask(
    "mere ghar mein gas nahi aa rahi hai, kya koi scheme hai?",
  );
  if (
    first.scope !== "clarify" ||
    !first.question ||
    !first.audio?.audio ||
    first.facts.lpg !== undefined
  )
    throw Error();
  const next = await ask(
    "Humare ghar mein kisi ke paas LPG connection nahi hai, naya chahiye",
    first.needs,
    first.question,
  );
  if (
    !next.targets.some((url) => url.includes("pmuy.gov.in")) ||
    next.facts.lpg !== "0"
  )
    throw Error();
});
await probe("Adaptive mixed needs", async () => {
  const result = await request(
    base + "/api/guest-assistant",
    { "Content-Type": "application/json" },
    JSON.stringify({
      message:
        "I need help opening my first bank account and locating a lost library card. What schemes can help?",
      lang: 0,
      field: "situation",
      topics: ["bank", "age"],
    }),
  );
  if (
    !result.targets.some((url) => url.includes("pmjdy.gov.in")) ||
    !result.uncovered.length
  )
    throw Error();
});

await probe("Income alongside interrupted electricity", async () => {
  const answer = await request(
    base + "/api/guest-assistant",
    { "Content-Type": "application/json" },
    JSON.stringify({
      field: "situation",
      lang: 1,
      topics: ["age", "bank"],
      message:
        "Meri salary 9000 rupaye har mahine hai, main Pune district Maharashtra mein rehta hoon aur ghar mein bijli nahi aa rahi hai.",
    }),
  );
  if (
    answer.scope !== "clarify" ||
    answer.facts.earnings !== "9000" ||
    answer.facts._state !== "Maharashtra" ||
    answer.facts._domicile ||
    answer.facts.solar
  )
    throw Error();
});
