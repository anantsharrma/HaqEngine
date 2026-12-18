const seen = new Set<string>();
let sent = 0;
let installed = false;

function clip(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function reportClientError(input: unknown, kind = "error") {
  if (typeof window === "undefined" || sent >= 5) return;
  const error = input instanceof Error ? input : null;
  const object = input && typeof input === "object" ? (input as any) : {};
  const message = clip(
    typeof input === "string"
      ? input
      : error?.message || object.message || "Unknown error",
    300,
  );
  if (!message || seen.has(message)) return;
  seen.add(message);
  sent++;
  const body = {
    kind,
    message,
    source: clip(error?.name || object.source, 120),
    stack: clip(error?.stack || object.stack, 1000),
    page: clip(window.location.pathname + window.location.hash, 200),
    url: clip(window.location.href.split("?")[0].split("#")[0], 200),
  };
  try {
    fetch("/api/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Reporting must never cause another crash.
  }
}

export function installErrorReporting() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (event) => {
    reportClientError(
      event.error ||
        event.message ||
        `${event.filename || "script"}:${event.lineno || 0}`,
      "window-error",
    );
  });
  window.addEventListener("unhandledrejection", (event) => {
    reportClientError(event.reason, "unhandled-rejection");
  });
}
