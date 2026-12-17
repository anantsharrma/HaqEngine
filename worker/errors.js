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
      "Referrer-Policy": "no-referrer",
    },
  });
}
export function failure(e) {
  return e instanceof Problem
    ? reply({ error: e.message }, e.code)
    : reply({ error: "Service unavailable. Retry later." }, 503);
}
