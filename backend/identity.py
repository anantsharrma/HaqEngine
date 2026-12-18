import hmac, secrets, re, json, js
from storage import binary, check, now, digest, token, b64, obj, unpack
from network import request
from urllib.parse import urlsplit
from email.utils import formatdate


def email_valid(s):
    return (
        isinstance(s, str)
        and len(s) <= 254
        and re.fullmatch(
            r"[a-zA-Z0-9_+%-]+(?:\.[a-zA-Z0-9_+%-]+)*@(?:[a-zA-Z0-9-]+\.)+[A-Za-z]{2,63}",
            s,
        )
    )


def ready(db):
    return bool(db.var("RESEND_API_KEY") and email_valid(db.var("EMAIL_FROM")))


async def mail(db, address, code="", alert=""):
    check(ready(db) and email_valid(address), 503)
    subject = alert or (
        "Your HaqEngine sign-in code" if code else "You signed in to HaqEngine"
    )
    info = alert or (
        f"Your code is {code}. It expires in 10 minutes. Never share it. If you did not request it, ignore this message."
        if code
        else f"Signed in on {formatdate(usegmt=True)}. Enable push in Alerts and allow notifications to receive scheme updates. Save your confirmed answers for checks every 72 hours."
    )
    guide = (
        ""
        if code or alert
        else """<h2>Your HaqEngine guide</h2><p>Speak or type your situation, review the extracted facts and check matching schemes. Verify eligibility on the official portal. Document checks run on your device.</p><p>Install from your browser menu or Add to Home Screen. You can disable notifications in Alerts.</p><a style="color:#15488f" href="https://haqengine.anantsharrmaa.workers.dev/#alerts">Open Alerts</a><p>If this was unexpected, secure your mailbox and sign in again to replace the session.</p>"""
    )
    html = f'<html lang="en"><body style="background:#f0f4fa;padding:24px"><main style="max-width:540px;margin:auto;background:white;padding:28px;color:#132951;font:16px/1.6 Arial"><strong>HaqEngine</strong><h1>{subject}</h1><p>{info}</p>{guide}</main></body></html>'
    res = await request(
        "https://api.resend.com/emails",
        "POST",
        {"Authorization": "Bearer " + db.var("RESEND_API_KEY")},
        {
            "from": "HaqEngine <" + db.var("EMAIL_FROM") + ">",
            "to": [address],
            "subject": subject,
            "text": info,
            "html": html,
        },
        8000,
    )
    check(res.ok, 503, "Email delivery unavailable. Try again later.")


async def alert(db, kind):
    try:
        db.limit("alert:" + kind, 6, 600000)
        await mail(
            db,
            db.var("NOTIFY_EMAIL") or db.var("EMAIL_FROM"),
            alert="HaqEngine " + kind + " failure",
        )
    except Exception:
        pass


async def vapid(db):
    if not db.get("key"):
        crypto = js.crypto.subtle
        pair = await crypto.generateKey(
            obj(dict(name="ECDSA", namedCurve="P-256")), True, obj(["sign", "verify"])
        )
        priv = await db.seal(
            "vapid", (await crypto.exportKey("jwk", pair.privateKey)).to_py()
        )
        pub = b64(unpack(await crypto.exportKey("raw", pair.publicKey)))
        if not db.get("key"):
            db.put("key", pub)
            db.put("priv", priv)
    return db.get("key")


def endpoint(sub):
    check(isinstance(sub, dict) and isinstance(sub.get("endpoint"), str))
    url = sub["endpoint"]
    check(
        len(url) < 2000
        and url.startswith(
            (
                "https://fcm.googleapis.com/",
                "https://updates.push.services.mozilla.com/",
                "https://web.push.apple.com/",
            )
        )
    )
    check(
        isinstance(sub.get("keys"), dict)
        and all(
            isinstance(sub["keys"].get(k), str)
            and re.fullmatch(r"[a-zA-Z0-9_-]{%d}" % size, sub["keys"][k])
            for k, size in [("auth", 22), ("p256dh", 87)]
        )
    )
    return url


async def notify(db, row):
    # The service worker displays a fixed message. No private payload is needed.
    url = endpoint(await db.open("push:" + row["id"], row["subscription"]))
    key = await js.crypto.subtle.importKey(
        "jwk",
        obj(await db.open("vapid", db.get("priv"))),
        obj(dict(name="ECDSA", namedCurve="P-256")),
        False,
        obj(["sign"]),
    )
    data = dict(
        aud="https://" + urlsplit(url).netloc,
        exp=now() // 1000 + 3600,
        sub=db.var("VAPID_CONTACT"),
    )
    jwt = b64(b'{"typ":"JWT","alg":"ES256"}') + "." + b64(json.dumps(data).encode())
    jwt += "." + b64(
        unpack(
            await js.crypto.subtle.sign(
                obj(dict(name="ECDSA", hash="SHA-256")), key, binary(jwt.encode())
            )
        )
    )
    res = await request(
        url,
        "POST",
        {"Authorization": "vapid t=" + jwt + ", k=" + db.get("key"), "TTL": "86400"},
        timeout=7000,
    )
    if res.status in (404, 410):
        db.run(
            "UPDATE accounts SET pending=0,subscription=NULL,endpoint=NULL WHERE endpoint=?",
            row["endpoint"],
        )
    elif res.ok:
        db.run("UPDATE accounts SET pending=0 WHERE endpoint=?", row["endpoint"])


async def session(db, row, existing=None):
    uid = row["id"]
    tok = existing or token()
    profile = await db.open(uid, row["vault"]) if row.get("vault") else None
    key = await vapid(db) if db.var("VAPID_CONTACT") else None
    check(db.one("SELECT id FROM accounts WHERE id=?", uid), 401)
    if not existing:
        db.run("DELETE FROM sessions WHERE account=?", uid)
        db.run("INSERT INTO sessions VALUES(?,?,?)", digest(tok), uid, now() + 3600000)
    ident = uid

    async def open_label(value):
        if not value:
            return ""
        try:
            return await db.open("links:" + ident, value)
        except Exception:
            return ""

    connected = []
    for r in db.run(
        "SELECT requester AS id,at,from_label AS label FROM links WHERE target=? AND status='active' UNION ALL SELECT target AS id,at,to_label AS label FROM links WHERE requester=? AND status='active' ORDER BY at DESC LIMIT 24",
        ident,
        ident,
    ):
        item = dict(r)
        item["label"] = await open_label(r.get("label"))
        connected.append(item)
    pending = []
    for r in db.run(
        "SELECT requester AS id,at,from_label AS label FROM links WHERE target=? AND status='pending' ORDER BY at DESC LIMIT 10",
        ident,
    ):
        item = dict(r)
        item["label"] = await open_label(r.get("label"))
        pending.append(item)
    return dict(
        token=tok,
        seen=db.one("SELECT seen FROM receipts WHERE account=?", uid).get("seen", 0),
        cloudVoice=bool(db.var("SARVAM_API_KEY")),
        ai=bool(db.var("GEMINI_API_KEY")),
        extras=db.reviewed(),
        profile=profile,
        due=row.get("due") or None,
        checked=row.get("checked") or None,
        push=bool(row.get("subscription")),
        vapidPublicKey=key,
        family=dict(connected=connected, pending=pending),
    )


async def authenticate(db, path, b, ip):
    if path == "email/status":
        return {"enabled": ready(db)}
    if path in ("register", "login"):
        db.limit("auth" + ip, 15)
        name = b.get("alias", "")
        proof = b.get("proof", "")
        check(
            isinstance(name, str)
            and re.fullmatch("[a-z0-9_-]{3,32}", name)
            and isinstance(proof, str)
            and re.fullmatch("[a-f0-9]{64}", proof)
        )
        uid = db.sign("alias:" + name)
        verifier = db.sign("password:" + uid + ":" + proof)
        if path == "register":
            check(db.one("SELECT count(*) n FROM accounts")["n"] < 100, 429)
            check(
                db.one(
                    "INSERT OR IGNORE INTO accounts(id,verifier) VALUES(?,?) RETURNING id",
                    uid,
                    verifier,
                ),
                409,
                "Choose another username",
            )
        row = db.one("SELECT * FROM accounts WHERE id=?", uid)
        check(
            hmac.compare_digest(row.get("verifier") or "", verifier),
            401,
            "Check username and password",
        )
        return await session(db, row)
    check(path in ("email/start", "email/verify"), 404)
    check(ready(db), 503, "Email unavailable. Sign in with your username.")
    db.limit("mail-ip:" + ip, 10, 600000)
    check(isinstance(b.get("email"), str))
    address = b["email"].strip().lower()
    check(email_valid(address))
    uid = db.sign("email:" + address)
    db.run("DELETE FROM challenges WHERE expires<=?", now())
    if path == "email/start":
        db.limit("mail-send:" + uid, 1)
        db.limit("mail-hour:" + uid, 4, 3600000)
        db.limit("mail-budget", 45, 86400000)
        challenge = token()
        code = f"{secrets.randbelow(100000000):08d}"
        proof = db.sign(f"otp:{uid}:{challenge}:{code}")
        db.run(
            "INSERT INTO challenges VALUES(?,?,?,?,0)",
            challenge,
            uid,
            proof,
            now() + 600000,
        )
        try:
            await mail(db, address, code)
        except Exception:
            db.run("DELETE FROM challenges WHERE challenge=?", challenge)
            raise
        return dict(challenge=challenge)
    challenge = b.get("challenge")
    code = b.get("code")
    check(
        isinstance(challenge, str)
        and len(challenge) <= 64
        and isinstance(code, str)
        and re.fullmatch("[0-9]{8}", code)
    )
    proof = db.sign(f"otp:{uid}:{challenge}:{code}")
    attempt = db.one(
        "UPDATE challenges SET attempts=attempts+1 WHERE challenge=? AND account=? AND expires>? AND attempts<5 RETURNING proof",
        challenge,
        uid,
        now(),
    )
    check(
        hmac.compare_digest(attempt.get("proof", ""), proof),
        401,
        "Invalid or expired code",
    )
    db.run("DELETE FROM challenges WHERE account=?", uid)
    db.run(
        "INSERT OR IGNORE INTO accounts(id) SELECT ? WHERE (SELECT count(*) FROM accounts)<100",
        uid,
    )
    row = db.one("SELECT * FROM accounts WHERE id=?", uid)
    check(row, 429)
    result = await session(db, row)
    try:
        await mail(db, address)
        result["notified"] = True
    except Exception:
        result["notified"] = False
    return dict(result, email=address)
