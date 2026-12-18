import base64, hashlib, hmac, json, secrets, time
import js
from pyodide.ffi import to_js
from settings import DDL
from fastapi import HTTPException


def check(ok, status=400, message="Check your input"):
    if not ok:
        raise HTTPException(status, message)


def now():
    return int(time.time() * 1000)


def b64(raw):
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def raw(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def digest(s):
    return b64(hashlib.sha256(s.encode()).digest())


def token():
    return secrets.token_urlsafe(32)


def obj(d):
    return to_js(d, dict_converter=js.Object.fromEntries)


def binary(data):
    return js.Uint8Array.new(to_js(data))


def unpack(data):
    return bytes(js.Uint8Array.new(data).to_py())


class Store:
    def __init__(self, ctx, env):
        self.sql = ctx.storage.sql
        self.env = env
        for stmt in DDL:
            self.run(stmt)

    def run(self, q, *args):
        return self.sql.exec(q, *args).toArray()

    def one(self, q, *args):
        rows = self.run(q, *args)
        return rows[0] if rows else {}

    def get(self, key):
        return self.one("SELECT value FROM meta WHERE id=?", key).get("value", "")

    def put(self, key, val):
        self.run("INSERT OR REPLACE INTO meta VALUES(?,?)", key, str(val))

    def var(self, k):
        return getattr(self.env, k, None) or ""

    def limit(self, key, count, ms=60000):
        t = now()
        self.run("DELETE FROM limits WHERE expires<=?", t)
        hits = self.one(
            "INSERT INTO limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET hits=hits+1 RETURNING hits",
            key,
            t + ms,
        )["hits"]
        check(hits <= count, 429, "Please try again later")

    def sign(self, s):
        return b64(hmac.digest(raw(self.env.PROFILE_KEY), s.encode(), "sha256"))

    async def key(self):
        return await js.crypto.subtle.importKey(
            "raw",
            binary(raw(self.env.PROFILE_KEY)),
            "AES-GCM",
            False,
            to_js(["encrypt", "decrypt"]),
        )

    async def seal(self, key, value):
        iv = secrets.token_bytes(12)
        ct = await js.crypto.subtle.encrypt(
            obj(
                dict(name="AES-GCM", iv=binary(iv), additionalData=binary(key.encode()))
            ),
            await self.key(),
            binary(
                json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()
            ),
        )
        return b64(iv) + "." + b64(unpack(ct))

    async def open(self, key, value):
        iv, ct = value.split(".")
        data = await js.crypto.subtle.decrypt(
            obj(
                dict(
                    name="AES-GCM",
                    iv=binary(raw(iv)),
                    additionalData=binary(key.encode()),
                )
            ),
            await self.key(),
            binary(raw(ct)),
        )
        return json.loads(unpack(data))

    def reviewed(self):
        return [
            dict(r, rules=json.loads(r["rules"]))
            for r in self.run(
                "SELECT * FROM candidates WHERE rules IS NOT NULL ORDER BY url"
            )
        ]
