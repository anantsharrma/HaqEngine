export class Problem extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
export function ensure(ok, code = 400, message = "Check your input") {
  if (!ok) throw new Problem(code, message);
}
export function reply(value, status = 200) {
  return Response.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Permissions-Policy": "camera=(), geolocation=(), microphone=()",
    },
  });
}
export function failure(e) {
  return e instanceof Problem
    ? reply({ error: e.message }, e.code)
    : reply({ error: "Service unavailable. Retry later." }, 503);
}
