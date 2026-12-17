const el = (id) => document.getElementById(id);
async function api(path, body) {
  const r = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + el("token").value,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    el("statusline").textContent = "Unavailable • " + r.status;
    throw Error(r.status);
  }
  return r.json();
}
async function load() {
  const root = document.querySelector("main");
  root.replaceChildren();
  const rows = await api("pending");
  el("statusline").textContent = rows.length + " pending";
  for (const r of rows) {
    const add = (tag, s) => {
      const x = document.createElement(tag);
      x.textContent = s;
      root.append(x);
      return x;
    };
    add("h2", r.topic ? "Haryana" : "PMUY");
    add("pre", "Previous\n" + r.previous);
    add("pre", "Candidate\n" + r.body);
    const summarize = add("button", "Gemini • public summary");
    summarize.onclick = async () => {
      summarize.disabled = true;
      try {
        const text = await api("summarize/" + r.id, {});
        if (summarize.isConnected) add("pre", "AI draft • verify against source\n" + text);
      } catch {
        el("statusline").textContent = "Summary unavailable. Check server configuration or review manually.";
      } finally {
        summarize.disabled = false;
      }
    };
    const note = add("input", "");
    note.placeholder = "Reviewed public note";
    for (const approve of [true, false])
      add("button", approve ? "Publish" : "Reject").onclick = async () => {
        await api("review/" + r.id, { approve, note: note.value });
        await load();
      };
  }
}
el("load").onclick = load;
el("scan").onclick = async () => {
  const result = await api("check", {});
  await load();
  el("statusline").textContent += " • " + result;
};
