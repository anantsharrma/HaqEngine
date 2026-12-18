from family import family, unlink
from identity import session
from assistant import help_user
from sources import staff, verify, coverage, recover, tick
from assistant import assistant, read, speech, audio_response
import asgi
from workers import WorkerEntrypoint, DurableObject, Response as WorkerResponse
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import JSONResponse
from urllib.parse import urlsplit
from storage import Store, check, now, digest
from identity import authenticate, endpoint, alert
from eligibility import scan
import hmac

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, redirect_slashes=False)


def reply(data, status=200):
    return JSONResponse(
        data,
        status_code=status,
        headers={
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "X-HaqEngine-Backend": "FastAPI",
        },
    )


@app.exception_handler(HTTPException)
async def problem(req, exc):
    return reply({"error": exc.detail}, exc.status_code)


@app.get("/api/health")
async def health(request: Request):
    db = request.scope["env"]
    return reply({"status": "ok", "revision": db.var("RELEASE_SHA")})


@app.get("/api/audio")
async def audio(request: Request):
    return await audio_response(request.scope["env"], request)


@app.post("/api/{path:path}")
async def api(path: str, request: Request):
    db = request.scope["env"]
    try:
        return reply(await dispatch(db, path, request))
    except HTTPException:
        raise
    except Exception as e:
        print("api-error", type(e).__name__)
        await alert(db, "server")
        return reply({"error": "Service unavailable"}, 503)


async def dispatch(db, path, request):
    auth = request.headers.get("authorization", "")
    ip = db.sign("ip:" + request.headers.get("cf-connecting-ip", "local"))
    db.limit(ip, 80)
    if path == "source-retry":
        check(
            db.var("ADMIN_TOKEN")
            and hmac.compare_digest(
                auth.encode(),
                (
                    "Bearer " + digest("source-recovery-v1:" + db.var("ADMIN_TOKEN"))
                ).encode(),
            ),
            403,
        )
        return await recover(db, request)
    check(request.headers.get("content-type") == "application/json", 405)
    maximum = 910000 if path in ("speech", "guest-speech") else 8192
    check(int(request.headers.get("content-length", maximum + 1)) <= maximum, 413)
    try:
        b = await request.json()
    except Exception:
        check(False)
    check(isinstance(b, dict))
    if path in ("login", "register") or path.startswith("email/"):
        return await authenticate(db, path, b, ip)
    if path.startswith("staff/"):
        db.limit("staff" + ip, 10)
        check(
            len(db.var("ADMIN_TOKEN")) >= 24
            and hmac.compare_digest(
                auth.encode(), ("Bearer " + db.var("ADMIN_TOKEN")).encode()
            ),
            403,
            "Access denied",
        )
        return await staff(db, path, b)
    if path == "client-error":
        db.limit("client-error:" + ip, 6)
        check(isinstance(b.get("message"), str) and b["message"].strip())
        await alert(db, "client")
        return {"ok": True}
    if path == "coverage":
        return coverage(db)
    if path == "verify-scheme":
        db.limit("official:" + ip, 12, 600000)
        db.limit("official-total", 90)
        return await verify(db, b.get("url"))
    if path == "guest-help":
        db.limit("guest-chat:" + ip, 12, 600000)
        return await help_user(db, b)
    if path == "guest-assistant":
        db.limit("guest-chat:" + ip, 12, 600000)
        return await assistant(db, b)
    if path == "guest-speech":
        db.limit("guest-mic:" + ip, 24, 600000)
        return await speech(db, b, ip)
    check(auth.startswith("Bearer "), 401, "Sign in again")
    row = db.one(
        "SELECT a.* FROM accounts a JOIN sessions s ON a.id=s.account WHERE token=? AND expires>?",
        digest(auth[7:]),
        now(),
    )
    check(row, 401, "Sign in again")
    uid = row["id"]
    if path == "resume":
        return await session(db, row, auth[7:])
    if path.startswith("family/"):
        return await family(db, row, path, b)
    if path == "help":
        db.limit("ai" + uid, 12)
        return await help_user(db, b)
    if path == "read":
        return await read(db, b, uid)
    if path == "speech":
        return await speech(db, b, uid)
    if path == "assistant":
        db.limit("ai" + uid, 12)
        return await assistant(db, b)
    if path == "updates":
        if not row.get("vault") or row.get("checked") == b.get("checked"):
            return dict(changed=False)
        return dict(
            changed=True,
            profile=await db.open(uid, row["vault"]),
            extras=db.reviewed(),
            due=row["due"],
            checked=row["checked"],
        )
    if path == "seen":
        t = b.get("seen")
        check(type(t) == int and 0 < t <= (row.get("checked") or 0))
        db.run(
            "INSERT INTO receipts VALUES(?,?) ON CONFLICT(account) DO UPDATE SET seen=max(seen,excluded.seen)",
            uid,
            t,
        )
    elif path == "save":
        db.limit("save:" + uid, 20)
        check(isinstance(b.get("facts"), dict))
        member = b.get("member", "self")
        result = await scan(db, row, b["facts"], member)
        if member != "self":
            other = db.one("SELECT * FROM accounts WHERE id=?", member[5:])
            check(other, 403)
            await scan(db, other, b["facts"], "link:" + uid)
        return result
    elif path == "rescan":
        db.limit("rescan:" + uid, 6)
        check(row.get("vault"), 400, "Save answers first")
        return await scan(db, row)
    elif path == "test-push":
        check(row.get("subscription"), 400, "Enable push first")
        db.limit("test:" + uid, 2, 600000)
        db.run("UPDATE accounts SET pending=1 WHERE id=?", uid)
    elif path == "push":
        sub = b.get("subscription")
        if sub is None:
            db.run(
                "UPDATE accounts SET subscription=NULL,endpoint=NULL,pending=0 WHERE id=?",
                uid,
            )
        else:
            check(db.var("VAPID_CONTACT"), 503)
            hashed = digest(endpoint(sub))
            sealed = await db.seal("push:" + uid, sub)
            db.run(
                "UPDATE accounts SET subscription=NULL,endpoint=NULL,pending=0 WHERE endpoint=?",
                hashed,
            )
            db.run(
                "UPDATE accounts SET subscription=?,endpoint=? WHERE id=?",
                sealed,
                hashed,
                uid,
            )
    elif path in ("logout", "delete"):
        db.run("DELETE FROM sessions WHERE account=?", uid)
        if path == "delete":
            for item in db.run(
                "SELECT requester,target FROM links WHERE requester=? OR target=?",
                uid,
                uid,
            ):
                await unlink(
                    db,
                    uid,
                    item["target"] if item["requester"] == uid else item["requester"],
                )
            db.run("DELETE FROM receipts WHERE account=?", uid)
            db.run("DELETE FROM challenges WHERE account=?", uid)
            db.run("DELETE FROM accounts WHERE id=?", uid)
    else:
        check(False, 404)
    return dict(ok=True)


class Registry(DurableObject):
    def __init__(self, ctx, env):
        super().__init__(ctx, env)
        self.db = Store(ctx, env)

    async def run_scan(self):
        try:
            await tick(self.db)
        except Exception:
            await alert(self.db, "scheduler")
            raise

    async def fetch(self, request):
        return await asgi.fetch(app, request, self.db)


class Default(WorkerEntrypoint):
    async def scheduled(self, controller):
        await self.registry().run_scan()

    def registry(self):
        return self.env.STORE.get(self.env.STORE.idFromName("haq-demo-v1"))

    async def fetch(self, request):
        url = urlsplit(request.url)
        if url.path.startswith("/api/"):
            if request.headers.get("Origin") not in (
                None,
                "",
                f"{url.scheme}://{url.netloc}",
            ):
                return WorkerResponse(
                    "{}", status=403, headers={"Cache-Control": "no-store"}
                )
            return await self.registry().fetch(request)
        if url.path in ("/admin", "/admin.html", "/review.js"):
            return WorkerResponse("Unavailable", status=404)
        return await self.env.ASSETS.fetch(request)
