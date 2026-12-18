"""CPython-only compatibility harness. Production runs backend/main.py."""

import inspect
import json
import urllib.parse

from fastapi import FastAPI

try:
    from .env import env_get
    from .errors import Problem, Reply, failure, reply
    from .routes import route
    from .security import now_ms
    from .services import (
        alertCrash,
        alertEdgeCrash,
        audioResponse,
        crashReport,
        recoverSource,
        seed,
        tick,
    )
    from .store import DoSql, Store, database
except ImportError:  # pragma: no cover - Worker runtime loads modules flat
    from env import env_get
    from errors import Problem, Reply, failure, reply
    from routes import route
    from security import now_ms
    from services import (
        alertCrash,
        alertEdgeCrash,
        audioResponse,
        crashReport,
        recoverSource,
        seed,
        tick,
    )
    from store import DoSql, Store, database

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


def _revision(env):
    return env_get(env, "RELEASE_SHA") or "local"


@app.get("/api/health")
def health():
    return {"status": "ok", "revision": "local"}


async def _maybe(value):
    if inspect.isawaitable(value):
        return await value
    return value


async def _read_json(request):
    body = await _maybe(request.text())
    parsed = json.loads(body) if body else None
    if not isinstance(parsed, dict):
        raise Problem(400, "Invalid request")
    return parsed


def _header(request, name):
    try:
        return request.headers.get(name)
    except Exception:
        return None


def _reply_obj(result):
    if isinstance(result, Reply):
        return result
    return reply(result if result is not None else {})


class _Handler:
    """Shared request handling used by the Durable Object."""

    def __init__(self, store, env):
        self.store = store
        self.env = env

    async def handle(self, request):
        path = urllib.parse.urlparse(str(request.url)).path
        method = str(request.method).upper()
        headers = request.headers
        try:
            if path == "/api/source-retry" and method == "POST":
                return _reply_obj(await recoverSource(self.store, self.env, request))
            if path == "/api/audio" and method == "GET":
                site = (headers.get("Sec-Fetch-Site") or "").lower()
                if site in ("cross-site", "same-site"):
                    return reply({}, 403)
                return _reply_obj(await audioResponse(self.store, self.env, request))
            if not path.startswith("/api/"):
                raise Problem(404, "Not found")
            content_type = headers.get("Content-Type") or ""
            if method != "POST" or content_type != "application/json":
                raise Problem(405, "Method not allowed")
            length_header = headers.get("Content-Length")
            length = int(length_header) if length_header is not None else 99999
            limit_size = 910000 if path in ("/api/speech", "/api/guest-speech") else 8192
            if length > limit_size:
                raise Problem(413, "Request too large")
            body = await _read_json(request)
            if headers.get("CF-Ray") and path == "/api/coverage" and not self.store.get("watchInitialized"):
                await tick(self.store, self.env)
            result = await route(self.store, self.env, request, path[5:], body)
            return _reply_obj(result)
        except Problem as e:
            return failure(e)
        except Exception as error:
            print("worker-error", repr(error))
            try:
                report = crashReport({"kind": "server", "message": str(error), "stack": "", "url": path})
                await alertCrash(self.store, self.env, "server", report)
            except Exception:
                pass
            return failure(error)


def _to_response(result):
    try:
        from workers import Response

        return Response(result.json_bytes(), status=result.status, headers=result.headers)
    except Exception:
        return result


def make_local_handler(store, env):
    handler = _Handler(store, env)

    async def handle(method, path, body=None, headers=None):
        class LocalRequest:
            def __init__(self):
                self.method = method
                self.url = "http://127.0.0.1" + path
                self._body = json.dumps(body if body is not None else {}).encode("utf-8")
                self._headers = {k.lower(): v for k, v in (headers or {}).items()}
                if "content-type" not in self._headers:
                    self._headers["content-type"] = "application/json"
                if "content-length" not in self._headers:
                    self._headers["content-length"] = str(len(self._body))

            @property
            def headers(self):
                return _CaseHeaders(self._headers)

            async def text(self):
                return self._body.decode("utf-8")

            async def json(self):
                return json.loads(self._body.decode("utf-8"))

        return await handler.handle(LocalRequest())

    return handle


class _CaseHeaders:
    def __init__(self, values):
        self._values = values

    def get(self, name, default=None):
        return self._values.get(str(name).lower(), default)


