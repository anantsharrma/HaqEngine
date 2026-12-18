"""Error and response helpers mirroring worker/errors.js."""

NO_STORE = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy": "camera=(), geolocation=(), microphone=()",
}


class Problem(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code
        self.message = message


def ensure(ok, code=400, message="Check your input"):
    if not ok:
        raise Problem(code, message)


class Reply:
    """JSON response value carried between routes and the HTTP boundary."""

    def __init__(self, value, status=200, headers=None):
        self.value = value
        self.status = status
        self.headers = dict(headers or {})

    def json_bytes(self):
        import json

        return json.dumps(self.value, ensure_ascii=False).encode("utf-8")


def reply(value, status=200, headers=None):
    h = dict(NO_STORE)
    h["Content-Type"] = "application/json; charset=utf-8"
    if headers:
        h.update(headers)
    return Reply(value, status, h)


def failure(e):
    if isinstance(e, Problem):
        return reply({"error": e.message}, e.code)
    return reply({"error": "Service unavailable. Retry later."}, 503)
