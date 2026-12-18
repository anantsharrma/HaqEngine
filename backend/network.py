import json
import js
from storage import obj, check


async def request(url, method="GET", headers=None, body=None, timeout=10000):
    args = dict(
        method=method,
        headers=headers or {},
        redirect="manual",
        signal=js.AbortSignal.timeout(timeout),
    )
    if isinstance(body, dict):
        args["headers"]["Content-Type"] = "application/json"
        args["body"] = json.dumps(body, ensure_ascii=False)
    elif body is not None:
        args["body"] = body
    try:
        return await js.fetch(url, obj(args))
    except Exception:
        check(False, 503, "Service unavailable. Please retry.")


async def post(url, headers, body, timeout=12000):
    r = await request(url, "POST", headers, body, timeout)
    check(r.ok, 503, "Service unavailable. Please retry.")
    return json.loads(await r.text())
