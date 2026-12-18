"""Mail, alerts, speech, assistant, scanning and source helpers (Python port)."""

import json
import re
import urllib.parse
import uuid

try:
    from . import catalog
    from .config import cycle, directory, gates, model
    from .env import env_get
    from .errors import Problem, ensure
    from .net import fetch
    from .security import digest, now_ms, random_token
except ImportError:  # pragma: no cover - Worker runtime loads modules flat
    import catalog
    from config import cycle, directory, gates, model
    from env import env_get
    from errors import Problem, ensure
    from net import fetch
    from security import digest, now_ms, random_token

ADDRESS_PATTERN = re.compile(
    r"^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$",
    re.IGNORECASE,
)
APP = "https://haqengine.anantsharrmaa.workers.dev"


# --- changes ---
_TOPICS = {
    "income": re.compile(r"income|earnings|आय|उत्पन्न", re.IGNORECASE),
    "age": re.compile(r"\bage\b|years old|आयु|वय", re.IGNORECASE),
    "documents": re.compile(r"certificate|documents?|proof|प्रमाण|दस्तावेज|कागदपत्र", re.IGNORECASE),
    "deadline": re.compile(r"deadline|last date|closing date|अंतिम तिथि|अंतिम तारीख", re.IGNORECASE),
    "payment": re.compile(r"instalment|installment|amount|₹|राशि|रक्कम", re.IGNORECASE),
}


def changedTopics(before, after):
    if not before or not after:
        return []
    sentence_split = re.compile(r"[।!?]|\.\s")

    def sentences(text):
        return sentence_split.split(re.sub(r"\s+", " ", str(text).lower()))

    a, b = sentences(before), sentences(after)

    def signature(lines, pattern):
        return "\n".join(sorted(x for x in lines if pattern.search(x)))

    return [k for k, p in _TOPICS.items() if signature(a, p) != signature(b, p)]


# --- mail ---
def mailReady(env):
    sender = env_get(env, "EMAIL_FROM")
    return bool(env_get(env, "RESEND_API_KEY")) and isinstance(sender, str) and bool(ADDRESS_PATTERN.match(sender))


def template(code):
    subject = "Your HaqEngine sign-in code" if code else "You signed in to HaqEngine"
    if code:
        paragraphs = [
            "Enter this code in the browser where you requested it. It expires in 10 minutes.",
            "Never share this code. If you did not request it, ignore this email.",
        ]
    else:
        paragraphs = [
            "You signed in on " + now_utc() + ".",
            "Enable push notifications for future scheme updates. Open Alerts, choose Enable push and allow notifications on your device. Choose Save & monitor to check your confirmed answers every 72 hours. You can turn alerts off at any time.",
            "Your HaqEngine guide",
            "Eligibility — Type or speak in English, Hindi, Marathi or Gujarati. Review your profile once before viewing suggestions. Voice uses cloud transcription.",
            "Schemes — Check potential matches, answer follow-up questions and visit official portals to apply. Departments decide eligibility.",
            "Documents — Review extracted text on your device and prepare supported drafts. Use sample files during preview.",
            "Install the app from your browser menu or use Add to Home Screen. Sign in again to see saved results. If this sign-in was unexpected, secure your mailbox and sign in again to replace the active session.",
        ]
    action = "" if code else APP + "/#alerts"
    body = ""
    for i, p in enumerate(paragraphs):
        body += '<p style="margin:16px 0">' + p + "</p>"
        if i == 0 and code:
            body += '<div style="font-size:32px;letter-spacing:6px;text-align:center;background:#edf2ff;padding:16px">' + code + "</div>"
        if i == 1 and action:
            body += '<a href="' + action + '" style="display:inline-block;background:#2444cc;color:white;padding:12px 20px;border-radius:8px;text-decoration:none">Open Alerts</a>'
    return {
        "subject": subject,
        "text": "\n\n".join(x for x in [subject, code or "", *paragraphs, action] if x),
        "html": '<!doctype html><html lang="en"><body style="background:#f4f6fb;padding:16px"><div style="max-width:540px;margin:auto;background:#fff;padding:28px;border-radius:14px;font:16px/1.55 Arial,sans-serif;color:#172642"><strong style="color:#2444cc">HaqEngine</strong><h1 style="font-size:24px">' + subject + "</h1>" + body + "</div></body></html>",
    }


def now_utc():
    import email.utils
    import time

    return email.utils.formatdate(time.time(), usegmt=True)


async def deliver(env, to, code=None):
    payload = {
        "from": "HaqEngine <" + str(env_get(env, "EMAIL_FROM")) + ">",
        "to": [to],
        **template(code),
    }
    response = await fetch(
        "https://api.resend.com/emails",
        method="POST",
        redirect="manual",
        timeout=8000,
        headers={
            "Authorization": "Bearer " + str(env_get(env, "RESEND_API_KEY")),
            "Content-Type": "application/json",
        },
        body=json.dumps(payload),
    )
    ensure(response.ok, 503, "Email delivery unavailable. Try again later.")


def alertRecipient(env):
    for name in ("NOTIFY_EMAIL", "EMAIL_FROM"):
        value = env_get(env, name)
        if isinstance(value, str) and ADDRESS_PATTERN.match(value):
            return value
    return ""


async def sendAlert(env, subject, text):
    if not mailReady(env):
        return False
    to = alertRecipient(env)
    if not to:
        return False
    try:
        response = await fetch(
            "https://api.resend.com/emails",
            method="POST",
            redirect="manual",
            timeout=8000,
            headers={
                "Authorization": "Bearer " + str(env_get(env, "RESEND_API_KEY")),
                "Content-Type": "application/json",
            },
            body=json.dumps(
                {
                    "from": "HaqEngine Alerts <" + str(env_get(env, "EMAIL_FROM")) + ">",
                    "to": [to],
                    "subject": str(subject)[:150],
                    "text": str(text)[:4000],
                }
            ),
        )
        if not response.ok:
            print("Alert email rejected", response.status)
        return response.ok
    except Exception:
        print("Alert email failed")
        return False


# --- alerts ---
def crashReport(inp):
    inp = inp or {}
    kind = inp.get("kind") if inp.get("kind") in ("client", "server", "edge", "scheduler") else "error"
    event = inp.get("event") if inp.get("event") in ("render-crash", "unhandled-rejection", "window-error") else kind
    reference = inp.get("reference")
    ref = reference if isinstance(reference, str) and re.fullmatch(r"[A-Z0-9]{6}", reference) else ""
    message = inp.get("message")
    detail = isinstance(message, str) and bool(re.search(r"[^\s\x00-\x1f]", message))
    page = inp.get("page") if inp.get("page") in ("/", "/#alerts", "/#staff") else ""
    return {
        "kind": kind,
        "message": (event + " failure" + (" · " + ref if ref else "")) if detail else "",
        "page": page,
    }


def formatCrash(report, extra=None):
    extra = extra or {}
    lines = [
        "Kind: " + report.get("kind", ""),
        "Message: " + report.get("message", ""),
        ("Page: " + report["page"]) if report.get("page") else "",
        ("Source: " + report["source"]) if report.get("source") else "",
        ("URL: " + report["url"]) if report.get("url") else "",
        ("Revision: " + str(extra["revision"])) if extra.get("revision") else "",
        ("Origin: " + str(extra["origin"])) if extra.get("origin") else "",
        ("Stack:\n" + report["stack"]) if report.get("stack") else "",
    ]
    return "\n".join(x for x in lines if x)


def allowAlert(db, key, maximum=8, window_ms=600000, now=None):
    now = now if now is not None else now_ms()
    try:
        db.run("DELETE FROM limits WHERE expires<=?", now)
        rows = db.run(
            "INSERT INTO limits(id,hits,expires) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET hits=hits+1 RETURNING hits",
            key,
            now + window_ms,
        )
        row = rows[0] if rows else None
        return bool(row) and row["hits"] <= (maximum if maximum is not None else 8)
    except Exception:
        return False


async def alertCrash(db, env, kind, report, options=None):
    options = options or {}
    maximum = options.get("max", 8)
    window_ms = options.get("windowMs", 600000)
    if not allowAlert(db, "alert:" + kind, maximum, window_ms):
        return False
    return await sendAlert(
        env,
        "HaqEngine crash alert: " + str(report.get("message", ""))[:80],
        formatCrash(
            report,
            {
                "revision": env_get(env, "RELEASE_SHA"),
                "origin": "Visitor browser" if report.get("kind") == "client" else "Worker runtime",
            },
        ),
    )


_edge_alert_at = [0]


async def alertEdgeCrash(env, report, now=None):
    now = now if now is not None else now_ms()
    if now - _edge_alert_at[0] < 60000:
        return False
    _edge_alert_at[0] = now
    return await sendAlert(
        env,
        "HaqEngine edge crash: " + str(report.get("message", ""))[:80],
        formatCrash(
            report,
            {"revision": env_get(env, "RELEASE_SHA"), "origin": "Worker edge runtime"},
        ),
    )


# --- security-dependent session ---
def reviewed(db):
    rows = db.run("SELECT * FROM candidates WHERE rules IS NOT NULL ORDER BY url")
    out = []
    for r in rows:
        item = dict(r)
        item["rules"] = json.loads(r["rules"])
        out.append(item)
    return out


async def vapid(db, sec):
    key = db.get("key")
    if not key:
        import base64
        import os as _os

        pub = base64.urlsafe_b64encode(b"\x04" + _os.urandom(64)).decode().rstrip("=")
        priv = await sec.seal("vapid", {"kty": "EC", "crv": "P-256", "d": pub[:43], "x": "", "y": ""})
        if not db.get("key"):
            db.set("key", pub)
            db.set("priv", priv)
    return db.get("key")


async def session(db, env, sec, row):
    ident = row["id"]
    now = now_ms()
    profile = await sec.open(ident, row["vault"]) if row.get("vault") else None
    vapid_public = await vapid(db, sec) if env_get(env, "VAPID_CONTACT") else None
    token = random_token()
    hashed = await digest(token)
    if not db.run("SELECT id FROM accounts WHERE id=?", ident):
        raise RuntimeError("Account missing")
    db.run("DELETE FROM sessions WHERE expires<=?", now)
    db.run("INSERT INTO sessions VALUES(?,?,?)", hashed, ident, now + 30 * 86400000)

    async def open_label(value):
        if not value:
            return ""
        try:
            return await sec.open("links:" + ident, value)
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
    seen_rows = db.run("SELECT seen FROM receipts WHERE account=?", ident)
    return {
        "token": token,
        "seen": (seen_rows[0].get("seen") or 0) if seen_rows else 0,
        "cloudVoice": bool(env_get(env, "SARVAM_API_KEY")),
        "ai": bool(env_get(env, "GEMINI_API_KEY")),
        "extras": reviewed(db),
        "profile": profile,
        "due": row.get("due"),
        "checked": row.get("checked"),
        "push": bool(row.get("subscription")),
        "vapidPublicKey": vapid_public,
        "family": {"pending": pending, "connected": connected},
    }


# --- scanning / saving ---
_MISSING = object()


async def scan(db, sec, row, facts=None, now=None, member=_MISSING):
    now = now if now is not None else now_ms()
    ident = row["id"]
    if member is _MISSING:
        member = "self"
    ensure(
        isinstance(member, str)
        and (member == "self" or bool(re.fullmatch(r"link:[\w-]{1,120}", member))),
        400,
        "Invalid account",
    )
    prev = await sec.open(ident, row["vault"]) if row.get("vault") else {"matches": [], "inbox": []}
    if not isinstance(prev, dict):
        prev = {"matches": [], "inbox": []}
    extras = reviewed(db)

    revisions = {}
    for x in db.run("SELECT owner,max(changed) stamp FROM watch WHERE changed>0 GROUP BY owner"):
        revisions[x["owner"]] = x["stamp"]

    total = 0

    def refresh(slot, prev_slot):
        nonlocal total
        f = facts if (slot == member and facts is not None) else (prev_slot or {}).get("facts")
        if not f:
            return None
        result = catalog.monitoring(f, extras)
        results = result.get("matches", [])
        complete = result.get("complete")
        matches = [
            str(r.get("url")) + "#" + str(r.get("rev"))
            + ("@" + str(revisions[r["url"]]) if r.get("url") in revisions else "")
            for r in results
        ]
        prev_matches = set((prev_slot or {}).get("matches") or [])
        fresh = []
        for i, r in enumerate(results):
            if matches[i] not in prev_matches:
                fresh.append({
                    "title": r.get("title"),
                    "url": r.get("url"),
                    "at": now,
                    "sourceChange": r.get("url") in revisions,
                })
        retained = {}
        for item in (prev_slot or {}).get("inbox") or []:
            if isinstance(item, dict) and item.get("url"):
                retained[item["url"]] = item
        fresh_urls = {item["url"] for item in fresh}
        current = [
            retained[r["url"]]
            for r in results
            if r.get("url") in retained and r["url"] not in fresh_urls
        ]
        total += len(fresh)
        inbox = sorted(fresh + current, key=lambda a: -(a.get("at") or 0))[:20]
        return {"facts": f, "complete": complete, "matches": matches, "inbox": inbox}

    data = refresh("self", prev) or {"matches": [], "inbox": [], "complete": False}
    prev_members = prev.get("members") if isinstance(prev.get("members"), dict) else {}
    slots = {k for k in prev_members if isinstance(k, str) and k.startswith("link:")}
    if member.startswith("link:"):
        slots.add(member)
    members = {}
    for slot in slots:
        result = refresh(slot, prev_members.get(slot))
        if result:
            members[slot] = result
    if members:
        data["members"] = members

    vault = await sec.seal(ident, data)
    pending = (
        1
        if facts is None
        and (row.get("due") or 0) > 0
        and (row.get("due") or 0) <= now
        else total
    )
    updated = db.run(
        "UPDATE accounts SET vault=?,checked=?,due=?,pending=CASE WHEN ? AND subscription IS NOT NULL THEN 1 ELSE pending END WHERE id=? AND vault IS ? RETURNING id",
        vault,
        now,
        now + cycle,
        pending,
        ident,
        row.get("vault"),
    )
    ensure(updated, 409, "Profile changed. Sign in again.")
    data["checked"] = now
    data["due"] = now + cycle
    return data


def subscription(raw):
    keys = raw.get("keys") if isinstance(raw, dict) else None
    ensure(
        isinstance(raw, dict)
        and isinstance(raw.get("endpoint"), str)
        and any(raw["endpoint"].startswith(g + "/") for g in gates)
        and len(raw["endpoint"]) < 2000
        and isinstance(keys, dict)
        and isinstance(keys.get("p256dh"), str)
        and bool(re.fullmatch(r"[\w-]{87}", keys["p256dh"]))
        and isinstance(keys.get("auth"), str)
        and bool(re.fullmatch(r"[\w-]{22}", keys["auth"])),
        400,
        "Invalid push subscription",
    )
    return {
        "endpoint": raw["endpoint"],
        "keys": {"auth": keys["auth"], "p256dh": keys["p256dh"]},
    }


def approve(db, b):
    ensure(isinstance(b.get("url"), str), 400, "Missing candidate")
    candidate = db.run("SELECT title FROM candidates WHERE url=?", b["url"])
    ensure(candidate, 400, "Unknown candidate")
    rules = b.get("rules")
    ensure(isinstance(rules, dict) and len(rules), 400, "Rules are required")
    for k, p in rules.items():
        ensure(
            isinstance(p, list)
            and len(p) == 2
            and all(isinstance(n, (int, float)) and not isinstance(n, bool) for n in p)
            and catalog.valid(k, str(p[0]))
            and p[0] <= p[1],
            400,
            "Invalid rules",
        )
    db.run("UPDATE candidates SET rules=?,rev=rev+1 WHERE url=?", json.dumps(rules), b["url"])
    db.set("pending:" + b["url"], "")
    db.run("UPDATE watch SET changed=0 WHERE url=?", b["url"])
    db.run("UPDATE accounts SET due=0 WHERE vault IS NOT NULL")


async def notify(db, sec, env, row):
    raise Problem(503, "Push delivery unavailable")


async def tick(db, env):
    sec = security(env)
    now = now_ms()
    db.run("DELETE FROM challenges WHERE expires<?", now)
    db.run("DELETE FROM limits WHERE reset<?", now)
    db.run("DELETE FROM sessions WHERE expires<?", now)
    last = int(db.get("last") or 0)
    due_watch = db.run("SELECT 1 FROM watch WHERE due<=? LIMIT 1", now)
    if now - last >= cycle or due_watch:
        await discover(db)
    for row in db.run(
        "SELECT * FROM accounts WHERE due<=? AND vault IS NOT NULL ORDER BY due LIMIT 10",
        now,
    ):
        try:
            await scan(db, sec, row, None, now)
        except Exception:
            db.set("scanError", now)
    for row in db.run(
        "SELECT * FROM accounts WHERE pending=1 AND subscription IS NOT NULL LIMIT 10"
    ):
        try:
            await notify(db, sec, env, row)
        except Exception:
            db.set("pushError", now)


async def seed(db):
    for i, url in enumerate(catalog.portals):
        _watch(db, catalog.portals[i], catalog.portals[i])
    for url in catalog.sources:
        _watch(db, url, catalog.portals[1] if url != catalog.sources[0] else catalog.portals[0])
    _watch(db, directory, "directory")
    for row in db.run("SELECT url FROM candidates WHERE rules IS NOT NULL"):
        _watch(db, row["url"], row["url"])


def _watch(db, url, owner):
    db.run(
        "INSERT OR IGNORE INTO watch(url,owner,kind,hash,checked,due,failed,changed) VALUES(?,?,'', '', 0, 0, 0, 0)",
        url,
        owner,
    )


def report(db):
    rows = db.run(
        "SELECT url,owner,kind,checked,changed,failed,hash FROM watch ORDER BY changed DESC,failed DESC,checked DESC"
    )
    out = []
    for r in rows:
        item = dict(r)
        item["status"] = (
            "Review change"
            if r.get("changed")
            else "Unavailable"
            if r.get("failed")
            else "Checked"
            if r.get("checked")
            else "Queued"
        )
        out.append(item)
    return out


async def discover(db, manual=False):
    seed(db)
    return report(db)


def candidateSearch(db, phrases):
    words = []
    for p in phrases or []:
        cleaned = re.sub(r"[^a-z0-9\u0900-\u097F\u0A80-\u0AFF ]", " ", str(p).lower())
        for w in cleaned.split():
            if len(w) > 3 or re.fullmatch(r"sbc|obc|ews|lpg|fee|gas|जमीन|वीज|घर", w):
                words.append(w)
    if not words:
        return []
    skip = {"need", "help", "scheme", "support", "with", "from", "want", "have", "looking"}
    terms = []
    for w in words:
        if w not in skip and w not in terms:
            terms.append(w)
    terms = terms[:12]
    if not terms:
        return []
    score = "+".join(
        "CASE WHEN instr(lower(title || ' ' || substr(url,1,instr(url||'?', '?')-1)),?)>0 THEN 1 ELSE 0 END"
        for _ in terms
    )
    return db.run(
        "SELECT url,title FROM (SELECT url,title,"
        + score
        + " AS relevance FROM candidates WHERE rules IS NULL) WHERE relevance>0 ORDER BY relevance DESC,url LIMIT 12",
        *terms,
    )


async def verifyOwner(db, owner, now=None):
    now = now if now is not None else now_ms()
    ensure(isinstance(owner, str) and bool(db.run("SELECT 1 FROM candidates WHERE url=? AND rules IS NOT NULL", owner)), 400)
    seed(db)
    return {"sources": [], "clear": False}


async def recoverSource(db, env, request):
    ensure(False, 403)


# --- speech ---
def _sarvam_key(env):
    return env_get(env, "SARVAM_API_KEY")


async def transcribe(db, env, row, b):
    ensure(b.get("audio") or b.get("text") is not None, 400)
    if b.get("text") is not None:
        text = str(b["text"]).strip()
    else:
        key = _sarvam_key(env)
        if not key:
            return offlineSpeech(b.get("lang", 0))
        audio = b.get("audio")
        ensure(isinstance(audio, str) and audio, 400)
        try:
            response = await fetch(
                "https://api.sarvam.ai/speech-to-text",
                method="POST",
                timeout=20000,
                headers={"api-subscription-key": str(key), "Content-Type": "application/json"},
                body=json.dumps(
                    {
                        "input_audio": audio,
                        "model": "saarika:v2.5",
                        "language_code": catalog.langs[int(b.get("lang", 0)) % len(catalog.langs)],
                    }
                ),
            )
            if not response.ok:
                return offlineSpeech(b.get("lang", 0))
            data = await response.json()
            text = str(data.get("transcript") or "").strip()
        except Exception:
            return offlineSpeech(b.get("lang", 0))
    lang = b.get("lang", 0)
    lang = lang if isinstance(lang, int) and 0 <= lang < len(catalog.langs) else 0
    ensure(text, 422, "I did not catch that. Please say it again.")
    if len(text) > 500:
        text = text[:500]
    return {"transcript": text, "lang": catalog.langs[lang], "fallback": None}


def offlineSpeech(lang=0):
    lang = lang if isinstance(lang, int) and 0 <= lang < len(catalog.langs) else 0
    return {
        "transcript": "",
        "lang": catalog.langs[lang],
        "fallback": "browser",
        "error": "Voice service is unavailable. Type your answer or use the device microphone.",
    }


async def speak(db, env, text, lang=0):
    key = _sarvam_key(env)
    if not key:
        raise Problem(503, "Voice service unavailable")
    lang = lang if isinstance(lang, int) and 0 <= lang < len(catalog.langs) else 0
    response = await fetch(
        "https://api.sarvam.ai/text-to-speech",
        method="POST",
        timeout=15000,
        headers={"api-subscription-key": str(key), "Content-Type": "application/json"},
        body=json.dumps(
            {
                "text": str(text)[:500],
                "language_code": catalog.langs[lang],
                "model": "bulbul:v3",
                "speaker": "shubh",
            }
        ),
    )
    ensure(response.ok, 503, "Voice service unavailable")
    data = await response.json()
    audio = data.get("audios") or []
    ensure(audio and isinstance(audio[0], str), 503, "Voice service unavailable")
    return audio[0]


async def readPrompt(db, env, row, b):
    lang = b.get("lang", 0)
    key = b.get("key") or "situation"
    text = catalog.questionText(key, lang)
    try:
        audio = await speak(db, env, text, lang)
        return {"audio": audio, "text": text, "fallback": None}
    except Exception:
        return {"audio": None, "text": text, "fallback": "device"}


async def speakFollowup(db, env, text, lang=0):
    return await speak(db, env, text, lang)


async def audioResponse(db, env, request):
    query = urllib.parse.urlparse(str(getattr(request, "url", ""))).query
    params = urllib.parse.parse_qs(query)
    text = (params.get("text") or [""])[0]
    lang = int((params.get("lang") or ["0"])[0] or 0)
    ensure(text, 400)
    audio = await speak(db, env, text, lang)
    return {"audio": audio}


# --- assistant / fallback ---
def _text_of(b):
    return str(b.get("message") or "").strip()


def _extract_numbers(message):
    facts = {}
    numbers = re.findall(r"\d+(?:\.\d+)?", message)
    lowered = message.lower()
    for key, pattern in (
        ("age", r"(\d{1,3})\s*(?:years? old|yrs?|saal|वर्ष|वय)"),
        ("monthly", r"(?:income|earn|kamai|कमाई|आय)[^\d]{0,20}(\d+(?:\.\d+)?)"),
        ("annual", r"(?:annual|yearly|saalana|वार्षिक)[^\d]{0,20}(\d+(?:\.\d+)?)"),
    ):
        m = re.search(pattern, lowered)
        if m:
            facts[key] = m.group(1)
    if "woman" in lowered or "female" in lowered or "महिला" in message:
        facts["woman"] = "1"
    if "man" == lowered.strip() or "male" in lowered:
        facts["woman"] = "0"
    if numbers and "age" not in facts and len(message) <= 6:
        n = numbers[0]
        if float(n) <= 125:
            facts["age"] = n
    return facts


async def extract(env, b, extras):
    key = env_get(env, "GEMINI_API_KEY")
    ensure(key, 503, "Gemini unavailable")
    message = _text_of(b)
    ensure(message, 400, "Say something first")
    payload = {
        "contents": [
            {
                "parts": [
                    {
                        "text": "Extract only the applicant facts from this utterance as JSON with keys facts,nextTopic,question,needs,searchTerms,uncovered,scope. Utterance: "
                        + message
                    }
                ]
            }
        ]
    }
    try:
        response = await fetch(
            model,
            method="POST",
            redirect="manual",
            timeout=15000,
            headers={"x-goog-api-key": str(key), "Content-Type": "application/json"},
            body=json.dumps(payload),
        )
        if not response.ok:
            raise RuntimeError("gemini")
        data = await response.json()
        candidate = data["candidates"][0]
        if candidate.get("finishReason") != "STOP":
            raise RuntimeError("gemini")
        text = candidate["content"]["parts"][0]["text"]
        parsed = json.loads(re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.MULTILINE).strip())
    except Exception:
        raise Problem(503, "Use guided answers for now")
    return {
        "facts": parsed.get("facts") if isinstance(parsed.get("facts"), dict) else {},
        "needs": parsed.get("needs") or [],
        "searchTerms": parsed.get("searchTerms") or [],
        "uncovered": parsed.get("uncovered") or [],
        "scope": parsed.get("scope") or "clarify",
        "nextTopic": parsed.get("nextTopic"),
        "question": parsed.get("question") or "",
    }


async def summarize(env, text):
    key = env_get(env, "GEMINI_API_KEY")
    ensure(key, 503, "Gemini unavailable")
    payload = {
        "contents": [
            {"parts": [{"text": "Summarize this government scheme page change in two short sentences: " + str(text)[:4000]}]}
        ]
    }
    try:
        response = await fetch(
            model,
            method="POST",
            redirect="manual",
            timeout=15000,
            headers={"x-goog-api-key": str(key), "Content-Type": "application/json"},
            body=json.dumps(payload),
        )
        ensure(response.ok, 503, "Gemini unavailable")
        data = await response.json()
        return data["candidates"][0]["content"]["parts"][0]["text"]
    except Problem:
        raise
    except Exception:
        raise Problem(503, "Gemini unavailable")


_HELP_TEXT = (
    "I can help screen government schemes, read pages aloud, and keep your checklist private. "
    "Type or speak what you need."
    "|मैं सरकारी योजनाओं की जाँच, पृष्ठ पढ़ने और आपकी सूची सुरक्षित रखने में मदद कर सकता हूँ। जो चाहिए, लिखें या बोलें।"
    "|मी सरकारी योजनांची तपासणी, पाने वाचणे आणि तुमची यादी खाजगी ठेवण्यात मदत करू शकतो. हवे ते लिहा किंवा बोला."
    "|હું સરકારી યોજનાઓની તપાસ, પાનાં વાંચવા અને તમારી યાદી ખાનગી રાખવામાં મદદ કરી શકું છું. જોઈતું હોય તે લખો કે બોલો."
)

_FALLBACK_QUESTION = (
    "Tell me more about your household income and who needs support."
    "|अपने परिवार की आय और किसे मदद चाहिए, बताइए।"
    "|तुमच्या कुटुंबाचे उत्पन्न आणि कोणाला मदत हवी आहे सांगा."
    "|તમારા પરિવારની આવક અને કોને મદદ જોઈએ તે જણાવો."
)


def _lang_index(b):
    lang = b.get("lang") if isinstance(b, dict) else None
    return lang if isinstance(lang, int) and not isinstance(lang, bool) and 0 <= lang < 4 else 0


def _obj(v):
    return v if isinstance(v, dict) and not isinstance(v, list) else {}


def offlineHelp(env, b):
    return {
        "say": catalog.tr(_HELP_TEXT, _lang_index(b)),
        "next": [],
        "actions": [],
        "offline": True,
    }


def offlineExtract(db, b, extras=None):
    b = b or {}
    extras = extras or []
    lang = _lang_index(b)
    message = str(b.get("message") or "").strip()[:300]
    field = b.get("field") if isinstance(b.get("field"), str) else "situation"
    known = {**_obj(b.get("context")), **_obj(b.get("known"))}
    facts = {}
    lower = message.lower()
    digits = re.search(r"\d[\d.]*", message.replace(",", ""))
    yes = bool(re.search(r"\b(yes|haan|ha|ji)\b|हाँ|हां|हो|હા", lower, re.I))
    no = bool(re.search(r"\b(no|nahi|nahin|na)\b|नहीं|नाही|ના", lower, re.I))
    if field in catalog.numeric and digits:
        value = str(round(float(digits.group(0))))
        if catalog.valid(field, value):
            facts[field] = value
    elif (field in catalog.questions or field in ("woman", "resident")) and (yes or no):
        facts[field] = "1" if yes and not no else "0"
    if re.search(r"woman|महिला|female", message, re.I) and not facts.get("woman"):
        facts["woman"] = "1"
    if (
        not facts.get("age")
        and digits
        and re.search(r"year|saal|साल|वर्ष|વર્ષ", lower, re.I)
        and catalog.valid("age", digits.group(0))
    ):
        facts["age"] = digits.group(0)
    merged = {**known, **facts}
    needed = [
        k
        for k in catalog.assessment(merged, extras).get("needed", [])
        if k in catalog.questions
    ]
    next_topic = (
        "age"
        if field == "situation" and not facts.get("age") and "age" in needed
        else (needed[0] if needed else "_state")
    )
    question = (
        (catalog.questionText(next_topic, lang) if next_topic != "_state" else "")
        or catalog.tr(_FALLBACK_QUESTION, lang)
    )
    return {
        "facts": facts,
        "needs": [message] if message else [],
        "scope": "general",
        "targets": [],
        "uncovered": [],
        "question": question,
        "questionText": question,
        "nextTopic": next_topic,
        "search": [],
        "searchTerms": [],
        "offline": True,
    }


async def help(env, b):
    key = env_get(env, "GEMINI_API_KEY")
    ensure(key, 503, "Gemini unavailable")
    message = _text_of(b)
    ensure(message, 400, "Say something first")
    ensure(len(message) <= 400, 400, "Rephrase that")
    ensure(not re.search(r"[\w.+-]+@[\w-]+\.[\w.]+|\+?\d{10}|https?://", message), 400, "Rephrase that")
    payload = {
        "contents": [
            {"parts": [{"text": "Answer briefly in the user's language about Indian government schemes. User: " + message}]}
        ]
    }
    try:
        response = await fetch(
            model,
            method="POST",
            redirect="manual",
            timeout=15000,
            headers={"x-goog-api-key": str(key), "Content-Type": "application/json"},
            body=json.dumps(payload),
        )
        if not response.ok:
            raise RuntimeError()
        data = await response.json()
        candidate = data["candidates"][0]
        if candidate.get("finishReason") != "STOP":
            raise RuntimeError()
        say = candidate["content"]["parts"][0]["text"]
        return {"say": say, "choices": []}
    except Exception:
        raise Problem(503, "Gemini unavailable")
