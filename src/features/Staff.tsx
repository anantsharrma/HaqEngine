import React, { useState } from "react";
import { api } from "../services/api";
import { questions } from "../services/catalog";
export function Staff() {
  const [token, T] = useState(""),
    [data, D] = useState<any>(),
    [msg, M] = useState("");
  async function run(action: string, url = "", rules?: any) {
    M("Working…");
    try {
      if (action === "summary") {
        const result = await api("staff/summary", { url }, token);
        M("Gemini draft • verify against source — " + result.summary);
        return;
      }
      D(await api("staff/" + action, { url, rules }, token));
      M("Review the official page before publishing criteria.");
    } catch (e) {
      M((e as Error).message);
    }
  }
  return (
    <main className="wrap">
      <section className="panel">
        <small>HAQENGINE / STAFF</small>
        <h1>Scheme review</h1>
        <input
          type="password"
          value={token}
          autoComplete="off"
          placeholder="Admin token"
          onChange={(e) => T(e.target.value)}
        />
        <div className="row">
          <button className="primary" onClick={() => run("list")}>
            Open queue
          </button>
          <button className="chip" onClick={() => run("discover")}>
            Check public sources
          </button>
          <a href="/">Exit</a>
        </div>
        <p role="status">{msg}</p>
        {data?.report.map((x: any) => (
          <p key={x.url}>
            <a target="_blank" rel="noreferrer" href={x.url}>
              {x.url}
            </a>{" "}
            · {x.status}
            {x.status !== "Unavailable" && (
              <button className="chip" onClick={() => run("summary", x.url)}>
                Summarize public text
              </button>
            )}
          </p>
        ))}
        <p>
          Criteria use inclusive [min,max] pairs. Yes = [1,1]. Publishing
          schedules every saved account for review. Amend the built-in schemes
          in source control.
        </p>
        <details>
          <summary>Available fields</summary>
          {Object.entries(questions).map(([k, v]) => (
            <p key={k}>
              {k} · {v.split("|")[0]}
            </p>
          ))}
        </details>
        {data?.rows.map((x: any) => (
          <form
            className="panel"
            key={x.url + x.rev}
            onSubmit={(e) => {
              e.preventDefault();
              try {
                const rules = JSON.parse(
                  String(new FormData(e.currentTarget).get("criteria")),
                );
                if (
                  confirm(
                    "I checked the official rules. Publish this screening filter?",
                  )
                )
                  run("approve", x.url, rules);
              } catch {
                M("Invalid JSON");
              }
            }}
          >
            <a href={x.url} target="_blank" rel="noreferrer">
              {x.title} ↗
            </a>
            <textarea
              name="criteria"
              required
              defaultValue={x.rules || ""}
              placeholder='{"resident":[1,1]}'
            />
            <button className="primary">
              Publish reviewed filter · v{x.rev + 1}
            </button>
          </form>
        ))}
      </section>
    </main>
  );
}
