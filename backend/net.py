"""Outbound HTTP that works on Cloudflare Python Workers and local CPython."""

import asyncio
import inspect
import json as _json
import urllib.error
import urllib.request

try:  # Cloudflare Python Workers runtime
    from workers import fetch as _worker_fetch
except Exception:  # pragma: no cover - local CPython
    _worker_fetch = None


class Headers:
    """Case-insensitive header view."""

    def __init__(self, raw=None):
        self._raw = {}
        if raw:
            items = None
            for attr in ("items",):
                fn = getattr(raw, attr, None)
                if callable(fn):
                    try:
                        items = list(fn())
                        break
                    except Exception:
                        items = None
            if items is None:
                try:
                    items = [(k, v) for k, v in raw]
                except Exception:
                    items = []
            for k, v in items:
                self._raw[str(k).lower()] = v

    def get(self, name, default=None):
        return self._raw.get(str(name).lower(), default)


class NetResponse:
    def __init__(self, status, headers, content):
        self.status = int(status)
        self.headers = headers if isinstance(headers, Headers) else Headers(headers)
        self._content = content or b""

    @property
    def ok(self):
        return 200 <= self.status < 300

    async def text(self):
        return self._content.decode("utf-8", "replace")

    async def json(self):
        return _json.loads(await self.text())

    async def bytes(self):
        return self._content

    async def array_buffer(self):
        return self._content


async def _maybe_await(value):
    if inspect.isawaitable(value):
        return await value
    return value


def _materialize(response):
    status = getattr(response, "status", 200)
    headers = getattr(response, "headers", None)
    content = None
    for attr in ("bytes", "array_buffer", "text"):
        fn = getattr(response, attr, None)
        if callable(fn):
            try:
                result = fn()
            except Exception:
                continue
            if inspect.isawaitable(result):
                raise RuntimeError("async pass required")
            content = result if attr != "text" else str(result).encode("utf-8")
            break
    if isinstance(content, str):
        content = content.encode("utf-8")
    return NetResponse(status, headers, content or b"")


async def _worker_response(response):
    status = getattr(response, "status", 200)
    headers = getattr(response, "headers", None)
    # Header iteration is safest done lazily through the wrapper.
    content = b""
    body = getattr(response, "body", None)
    if body is not None and not callable(body):
        try:
            content = bytes(body)
        except Exception:
            content = b""
    else:
        for attr in ("bytes", "text", "json"):
            fn = getattr(response, attr, None)
            if not callable(fn):
                continue
            try:
                result = fn()
                result = await _maybe_await(result)
            except Exception:
                continue
            if attr == "bytes":
                content = bytes(result)
            elif attr == "text":
                content = str(result).encode("utf-8")
            else:
                content = _json.dumps(result).encode("utf-8")
            break
    hdrs = {}
    if headers is not None:
        try:
            items = headers.items() if callable(getattr(headers, "items", None)) else None
            if items is not None:
                hdrs = dict(items())
        except Exception:
            hdrs = {}
    return NetResponse(status, hdrs, content)


def _local_sync(url, method, headers, body, timeout_ms):
    data = None
    if body is not None:
        data = body.encode("utf-8") if isinstance(body, str) else bytes(body)

    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            return None

    opener = urllib.request.build_opener(NoRedirect())
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers=headers or {"User-Agent": "HaqEngine/1.0"},
    )
    try:
        with opener.open(req, timeout=(timeout_ms or 8000) / 1000.0) as resp:
            content = resp.read()
            return NetResponse(resp.status, dict(resp.headers.items()), content)
    except urllib.error.HTTPError as err:
        try:
            content = err.read()
        except Exception:
            content = b""
        return NetResponse(err.code, dict(err.headers.items()), content)


async def fetch(url, method="GET", headers=None, body=None, redirect="manual", timeout=8000):
    """Return a NetResponse. Raises on network failure or timeout."""
    if _worker_fetch is not None:
        kwargs = {"method": method}
        if headers is not None:
            kwargs["headers"] = dict(headers)
        if body is not None:
            kwargs["body"] = body
        if redirect is not None:
            try:
                kwargs["redirect"] = redirect
            except Exception:
                pass
        coro = _worker_fetch(url, **kwargs)
        if timeout:
            try:
                response = await asyncio.wait_for(coro, timeout / 1000.0)
            except asyncio.TimeoutError:
                raise RuntimeError("Request timed out")
        else:
            response = await coro
        return await _worker_response(response)
    return await asyncio.to_thread(_local_sync, url, method, headers, body, timeout)
