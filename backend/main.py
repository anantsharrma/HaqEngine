"""Cloudflare Python Worker entry: FastAPI app, Durable Object store and API gateway."""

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
except ImportError:  # pragma: no cover - Worker runtime loads main.py as a top-level module
    import os
    import sys

    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    from backend.env import env_get
    from backend.errors import Problem, Reply, failure, reply
    from backend.routes import route
    from backend.security import now_ms
    from backend.services import (
        alertCrash,
        alertEdgeCrash,
        audioResponse,
        crashReport,
        recoverSource,
        seed,
        tick,
    )
    from backend.store import DoSql, Store, database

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
            if method != "POST":
                raise Problem(405, "Method not allowed")
            ensure_json = (headers.get("Content-Type") or "").strip().lower()
            if ensure_json != "application/json":
                raise Problem(415, "Use application/json")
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


try:  # Cloudflare Python Workers runtime
    from workers import DurableObject

    class Registry(DurableObject):
        def __init__(self, ctx, env):
            self.ctx = ctx
            self.env = env
            self.db = database(DoSql(ctx.storage.sql))
            self.handler = _Handler(self.db, env)

        async def runScan(self):
            revision = _revision(self.env)
            if self.db.get("seedRevision") != revision:
                seed(self.db)
                self.db.set("seedRevision", revision)
            if not self.db.get("watchInitialized"):
                self.db.set("watchInitialized", 1)
                self.db.set("last", now_ms())
            await tick(self.db, self.env)
            return {"ok": True}

        async def fetch(self, request):
            result = await self.handler.handle(request)
            if isinstance(result, Reply):
                return _to_response(result)
            return result

    def _registry(env):
        stub = env_get(env, "STORE")
        return stub.get(stub.idFromName("haq-demo-v1"))

    from workers import WorkerEntrypoint

    class Default(WorkerEntrypoint):
        async def fetch(self, request):
            path = urllib.parse.urlparse(str(request.url)).path
            method = str(request.method).upper()
            try:
                if path == "/api/health" and method == "GET":
                    return _to_response(reply({"status": "ok", "revision": _revision(self.env)}))
                if path.startswith("/api/"):
                    origin = _header(request, "Origin")
                    site = (_header(request, "Sec-Fetch-Site") or "").lower()
                    parsed = urllib.parse.urlparse(str(request.url))
                    if (origin and origin != parsed.scheme + "://" + parsed.netloc) or site == "cross-site":
                        return _to_response(reply({}, 403))
                    return await _registry(self.env).fetch(request)
                if path in ("/admin", "/admin.html", "/review.js"):
                    return _to_response(reply("Unavailable", 404))
            except Problem as e:
                return _to_response(failure(e))
            except Exception as error:
                print("edge-error", repr(error))
                try:
                    await alertEdgeCrash(self.env, crashReport({"kind": "edge", "message": str(error)}))
                except Exception:
                    pass
                return _to_response(failure(error))
            assets = env_get(self.env, "ASSETS")
            if assets is not None:
                return await assets.fetch(request)
            return _to_response(reply("Not found", 404))

        async def scheduled(self, controller=None, *args):
            try:
                await _registry(self.env).runScan()
            except Exception as error:
                try:
                    await alertEdgeCrash(self.env, crashReport({"kind": "scheduler", "message": str(error)}))
                except Exception:
                    pass
                raise

except ImportError:  # pragma: no cover - local CPython
    pass
