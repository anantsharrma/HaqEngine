const seen = new Set<string>();
let sent = 0;
let installed = false;

// Never transmit arbitrary exception text, stack frames, URLs or form values.
export function reportClientError(input: unknown, kind = "error") {
  if (typeof window === "undefined" || sent >= 5) return;
  const event = [
    "window-error",
    "unhandled-rejection",
    "render-crash",
  ].includes(kind)
    ? kind
    : "error";
  const name =
    input instanceof Error &&
    ["TypeError", "RangeError", "ReferenceError", "SyntaxError"].includes(
      input.name,
    )
      ? input.name
      : "Error";
  const message = event + " / " + name;
  if (seen.has(message)) return;
  seen.add(message);
  sent++;
  const page =
    window.location?.hash === "#alerts"
      ? "/#alerts"
      : window.location?.hash === "#staff"
        ? "/#staff"
        : "/";
  const ref = (input as { reference?: string })?.reference;
  const body = {
    kind: event,
    message,
    page,
    reference:
      typeof ref === "string" && /^[A-Z0-9]{6}$/.test(ref) ? ref : undefined,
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
