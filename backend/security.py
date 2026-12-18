"""Crypto helpers matching worker/services/security.js (pure Python AES-256-GCM)."""

import base64
import hashlib
import hmac
import json
import os

try:
    from .env import env_get
    from .errors import ensure
except ImportError:  # pragma: no cover - Worker runtime loads modules flat
    from env import env_get
    from errors import ensure


def b64(data):
    return base64.urlsafe_b64encode(bytes(data)).decode("ascii").rstrip("=")


def unb64(value):
    s = str(value)
    s += "=" * (-len(s) % 4)
    return base64.urlsafe_b64decode(s.encode("ascii"))


def random_token():
    return b64(os.urandom(32))


def now_ms():
    import time

    return int(time.time() * 1000)


async def digest(value):
    return b64(hashlib.sha256(str(value).encode("utf-8")).digest())


# --- AES-256-GCM (portable, no external deps) ---


def _xtime(a):
    a <<= 1
    if a & 0x100:
        a = (a & 0xFF) ^ 0x1B
    return a & 0xFF


def _gmul(a, b):
    p = 0
    for _ in range(8):
        if b & 1:
            p ^= a
        a = _xtime(a)
        b >>= 1
    return p


def _build_sbox():
    p = 1
    q = 1
    sbox = [0] * 256
    while True:
        p = p ^ _xtime(p)
        q ^= (q << 1) & 0xFF
        q ^= (q << 2) & 0xFF
        q ^= (q << 4) & 0xFF
        q &= 0xFF
        if q & 0x80:
            q ^= 0x09
        x = (
            q
            ^ ((q << 1) | (q >> 7))
            ^ ((q << 2) | (q >> 6))
            ^ ((q << 3) | (q >> 5))
            ^ ((q << 4) | (q >> 4))
        )
        sbox[p] = (x ^ 0x63) & 0xFF
        if p == 1:
            break
    sbox[0] = 0x63
    return sbox


SBOX = _build_sbox()


def _expand_key(key):
    nk = len(key) // 4
    nr = nk + 6
    w = [list(key[4 * i : 4 * i + 4]) for i in range(nk)]
    rcon = 1
    for i in range(nk, 4 * (nr + 1)):
        temp = list(w[i - 1])
        if i % nk == 0:
            temp = [SBOX[b] for b in temp[1:] + temp[:1]]
            temp[0] ^= rcon
            rcon = _xtime(rcon)
        elif nk > 6 and i % nk == 4:
            temp = [SBOX[b] for b in temp]
        w.append([w[i - nk][j] ^ temp[j] for j in range(4)])
    return w, nr


def _encrypt_block(block, w, nr):
    s = [block[i] ^ w[i // 4][i % 4] for i in range(16)]
    for rnd in range(1, nr + 1):
        s = [SBOX[b] for b in s]
        t = list(s)
        for r in range(1, 4):
            for c in range(4):
                s[r + 4 * c] = t[r + 4 * ((c + r) % 4)]
        if rnd < nr:
            ns = [0] * 16
            for c in range(4):
                a0, a1, a2, a3 = s[4 * c : 4 * c + 4]
                ns[4 * c] = _gmul(a0, 2) ^ _gmul(a1, 3) ^ a2 ^ a3
                ns[4 * c + 1] = a0 ^ _gmul(a1, 2) ^ _gmul(a2, 3) ^ a3
                ns[4 * c + 2] = a0 ^ a1 ^ _gmul(a2, 2) ^ _gmul(a3, 3)
                ns[4 * c + 3] = _gmul(a0, 3) ^ a1 ^ a2 ^ _gmul(a3, 2)
            s = ns
        for i in range(16):
            s[i] ^= w[4 * rnd + i // 4][i % 4]
    return bytes(s)


_R = 0xE1000000000000000000000000000000


def _gf128_mul(x, y):
    z = 0
    v = y
    for i in range(128):
        if (x >> (127 - i)) & 1:
            z ^= v
        if v & 1:
            v = (v >> 1) ^ _R
        else:
            v >>= 1
    return z


def _ghash(h_int, aad, ct):
    y = 0

    def update(data):
        nonlocal y
        for i in range(0, len(data), 16):
            block = data[i : i + 16]
            if len(block) < 16:
                block = block + b"\x00" * (16 - len(block))
            y = _gf128_mul(y ^ int.from_bytes(block, "big"), h_int)

    update(aad)
    update(ct)
    lengths = ((len(aad) * 8) << 64) | (len(ct) * 8)
    return _gf128_mul(y ^ lengths, h_int)


def _inc32(counter):
    return (counter & ~0xFFFFFFFF) | (((counter & 0xFFFFFFFF) + 1) & 0xFFFFFFFF)


def _gcm(key, nonce, data, aad):
    w, nr = _expand_key(key)

    def enc_block(value):
        return int.from_bytes(
            _encrypt_block(value.to_bytes(16, "big"), w, nr), "big"
        )

    h_int = enc_block(0)
    j0 = int.from_bytes(nonce + b"\x00\x00\x00\x01", "big")
    out = bytearray()
    counter = j0
    for i in range(0, len(data), 16):
        counter = _inc32(counter)
        ks = enc_block(counter).to_bytes(16, "big")
        chunk = data[i : i + 16]
        out.extend(bytes(a ^ b for a, b in zip(chunk, ks)))
    result = bytes(out)
    tag = _ghash(h_int, aad, result) ^ enc_block(j0)
    return result, tag.to_bytes(16, "big")


def aesgcm_encrypt(key, nonce, plaintext, aad):
    ct, tag = _gcm(key, nonce, plaintext, aad)
    return ct + tag


def aesgcm_decrypt(key, nonce, ciphertext, aad):
    if len(ciphertext) < 16:
        raise ValueError("Invalid ciphertext")
    ct, tag = ciphertext[:-16], ciphertext[-16:]
    w, nr = _expand_key(key)

    def enc_block(value):
        return int.from_bytes(
            _encrypt_block(value.to_bytes(16, "big"), w, nr), "big"
        )

    h_int = enc_block(0)
    j0 = int.from_bytes(nonce + b"\x00\x00\x00\x01", "big")
    expected = (_ghash(h_int, aad, ct) ^ enc_block(j0)).to_bytes(16, "big")
    if not hmac.compare_digest(tag, expected):
        raise ValueError("Decryption failed")
    out = bytearray()
    counter = j0
    for i in range(0, len(ct), 16):
        counter = _inc32(counter)
        ks = enc_block(counter).to_bytes(16, "big")
        chunk = ct[i : i + 16]
        out.extend(bytes(a ^ b for a, b in zip(chunk, ks)))
    return bytes(out)


class Sec:
    def __init__(self, raw):
        self.raw = raw

    async def sign(self, value):
        return b64(
            hmac.new(self.raw, str(value).encode("utf-8"), hashlib.sha256).digest()
        )

    async def seal(self, ident, obj):
        iv = os.urandom(12)
        plain = json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode(
            "utf-8"
        )
        ct = aesgcm_encrypt(self.raw, iv, plain, str(ident).encode("utf-8"))
        return b64(iv) + "." + b64(ct)

    async def open(self, ident, value):
        parts = str(value).split(".")
        if len(parts) != 2:
            raise ValueError("Invalid sealed value")
        iv = unb64(parts[0])
        ct = unb64(parts[1])
        if len(iv) != 12:
            raise ValueError("Invalid nonce")
        plain = aesgcm_decrypt(self.raw, iv, ct, str(ident).encode("utf-8"))
        return json.loads(plain.decode("utf-8"))


def security(env):
    key = env_get(env, "PROFILE_KEY")
    ensure(key and len(str(key)) >= 40, 503, "Configure PROFILE_KEY first")
    try:
        raw = unb64(key)
    except Exception:
        raise Problem_key()
    ensure(len(raw) == 32, 503, "Invalid PROFILE_KEY")
    return Sec(raw)


def Problem_key():
    from .errors import Problem

    return Problem(503, "Invalid PROFILE_KEY")


def limit(db, ident, maximum, ms=60000):
    now = now_ms()
    db.run("DELETE FROM limits WHERE expires<=?", now)
    rows = db.run(
        "INSERT INTO limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET hits=hits+1 RETURNING hits",
        ident,
        now + ms,
    )
    ensure(rows and rows[0]["hits"] <= maximum, 429, "Please try again later")
