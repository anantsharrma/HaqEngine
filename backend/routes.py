"""HTTP API routes: Python port of worker/routes/accounts.js and email.js."""

import re
import secrets

try:
    from .catalog import valid, validFocus, profileValue
    from .env import env_get
    from .errors import Problem, ensure, reply
    from .security import digest, limit, now_ms, random_token, security
    from .services import (
        ADDRESS_PATTERN,
        alertCrash,
        approve,
        candidateSearch,
        changedTopics,
        crashReport,
        deliver,
        discover,
        extract,
        help,
        mailReady,
        offlineExtract,
        offlineHelp,
        readPrompt,
        report,
        reviewed,
        scan,
        session,
        speakFollowup,
        subscription,
        summarize,
        transcribe,
        verifyOwner,
    )
except ImportError:  # pragma: no cover - Worker runtime loads modules flat
    from catalog import valid, validFocus, profileValue
    from env import env_get
    from errors import Problem, ensure, reply
    from security import digest, limit, now_ms, random_token, security
    from services import (
        ADDRESS_PATTERN,
        alertCrash,
        approve,
        candidateSearch,
        changedTopics,
        crashReport,
        deliver,
        discover,
        extract,
        help,
        mailReady,
        offlineExtract,
        offlineHelp,
        readPrompt,
        report,
        reviewed,
        scan,
        session,
        speakFollowup,
        subscription,
        summarize,
        transcribe,
        verifyOwner,
    )

ALIAS_RE = re.compile(r"^[a-z0-9_-]{3,32}$")
PROOF_RE = re.compile(r"^[a-f0-9]{64}$")
HANDLE_RE = re.compile(r"^[\w.-]{3,40}$")
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
LINK_ID_RE = re.compile(r"^[\w.:-]{1,200}$")


def _generate_code():
    while True:
        value = secrets.randbelow(4200000000)
        if value < 4200000000:
            return str(value % 100000000).zfill(8)


async def emailRoute(db, env, sec, ip, path, b):
    stage = {"status": _email_status, "start": _email_start, "verify": _email_verify}.get(
        path[6:]
    )
    ensure(stage, 404)
    result = stage(db, env, sec, ip, b)
    if hasattr(result, "__await__"):
        return await result
    return result


def _email_status(db, env, sec=None, ip=None, b=None):
    return {"enabled": mailReady(env), "fallback": "username"}


async def _email_start(db, env, sec, ip, b):
    return await _email_verification(db, env, sec, ip, b, True)


async def _email_verify(db, env, sec, ip, b):
    user = await _email_verification(db, env, sec, ip, b, False)
    try:
        await deliver(env, user["email"])
        notified = True
    except Exception:
        notified = False
    return {**user, "notified": notified}


async def _email_verification(db, env, sec, ip, b, starting):
    ensure(
        mailReady(env),
        503,
        "Email sign-in is awaiting sender configuration. Use a username or guest access.",
    )
    limit(db, "mail-ip:" + ip, 10, 600000)
    email = b.get("email")
    ensure(isinstance(email, str) and len(email) <= 254)
    email = email.strip().lower()
    ensure(bool(ADDRESS_PATTERN.match(email)))
    ident = await sec.sign("email:" + email)
    now = now_ms()
    db.run("DELETE FROM challenges WHERE expires<=?", now)
    if starting:
        limit(db, "mail-send:" + ident, 1)
        limit(db, "mail-hour:" + ident, 4, 3600000)
        limit(db, "mail-budget", 45, 86400000)
        challenge = random_token()
        code = _generate_code()
        proof = await sec.sign("otp:" + ident + ":" + challenge + ":" + code)
        db.run(
            "INSERT INTO challenges VALUES(?,?,?,?,0)",
            challenge,
            ident,
            proof,
            now + 600000,
        )
        try:
            await deliver(env, email, code)
        except Exception:
            db.run("DELETE FROM challenges WHERE challenge=?", challenge)
            raise
        return {"challenge": challenge}
    challenge = b.get("challenge")
    code = b.get("code")
    ensure(
        isinstance(challenge, str)
        and len(challenge) <= 64
        and isinstance(code, str)
        and bool(re.fullmatch(r"\d{8}", code))
    )
    proof = await sec.sign("otp:" + ident + ":" + challenge + ":" + code)
    attempts = db.run(
        "UPDATE challenges SET attempts=attempts+1 WHERE challenge=? AND account=? AND expires>? AND attempts<5 RETURNING proof",
        challenge,
        ident,
        now_ms(),
    )
    ensure(attempts and attempts[0].get("proof") == proof, 401, "Invalid or expired code")
    db.run("DELETE FROM challenges WHERE account=?", ident)
    db.run(
        "INSERT OR IGNORE INTO accounts(id) SELECT ? WHERE (SELECT count(*) FROM accounts)<100",
        ident,
    )
    rows = db.run("SELECT * FROM accounts WHERE id=?", ident)
    ensure(rows, 429, "Registration is currently at capacity")
    return await session(db, env, sec, rows[0])


async def route(db, env, request, path, b):
    sec = security(env)
    now = now_ms()
    headers = request.headers
    ip = await sec.sign("ip:" + (headers.get("CF-Connecting-IP") or "local"))
    limit(db, ip, 80)

    async def converse():
        result = await extract(env, b, reviewed(db))
        if result.get("scope") == "uncovered" or result.get("uncovered"):
            result["search"] = candidateSearch(
                db,
                [
                    *(result.get("searchTerms") or []),
                    *(result.get("uncovered") or []),
                    *(result.get("needs") or []),
                ],
            )
        else:
            result["search"] = []
        if result.get("question") and b.get("voice") is True and env_get(env, "SARVAM_API_KEY"):
            try:
                result["audio"] = await speakFollowup(db, env, result["question"], b.get("lang"))
            except Exception:
                pass
        return result

    if path == "guest-assistant":
        limit(db, "guest-chat:" + ip, 12, 600000)
        limit(db, "quota", 150, 86400000)
        return await converse()
    if path == "guest-help":
        limit(db, "guest-chat:" + ip, 12, 600000)
        limit(db, "quota", 150, 86400000)
        result = await help(env, {**b, "known": []})
        if result.get("say") and b.get("voice") is True and env_get(env, "SARVAM_API_KEY"):
            try:
                result["audio"] = await speakFollowup(db, env, result["say"], b.get("lang"))
            except Exception:
                pass
        return result
    if path == "guest-speech":
        limit(db, "guest-mic:" + ip, 24, 600000)
        return await transcribe(db, env, {"id": ip}, b)
    if path == "client-error":
        limit(db, "client-error:" + ip, 6, 60000)
        report_data = crashReport(
            {
                "kind": "client",
                "message": b.get("message"),
                "event": b.get("kind"),
                "reference": b.get("reference"),
                "source": b.get("source"),
                "page": b.get("page"),
                "url": b.get("url"),
                "stack": b.get("stack"),
            }
        )
        ensure(report_data["message"], 400, "Missing error report")
        print("client-error", report_data)
        await alertCrash(db, env, "client", report_data)
        return {"ok": True}
    if path == "verify-scheme":
        limit(db, "official:" + ip, 12, 600000)
        limit(db, "official-total", 90, 60000)
        return await verifyOwner(db, b.get("url"))
    if path == "coverage":
        sources = []
        for item in report(db):
            row = {
                "url": item.get("url"),
                "owner": item.get("owner"),
                "status": item.get("status"),
                "checked": item.get("checked"),
                "changed": item.get("changed"),
            }
            if item.get("changed") and item.get("owner") != "directory":
                row["topics"] = changedTopics(
                    db.get("previous:" + item["url"]),
                    db.get("excerpt:" + item["url"]),
                )
            row["failed"] = item.get("failed")
            sources.append(row)
        count_rows = db.run("SELECT count(*) n FROM candidates WHERE rules IS NULL")
        return {"sources": sources, "count": count_rows[0]["n"]}
    if path.startswith("email/"):
        return await emailRoute(db, env, sec, ip, path, b)
    auth = headers.get("Authorization") or ""
    if path.startswith("staff/"):
        limit(db, "staff" + ip, 10)
        admin = env_get(env, "ADMIN_TOKEN")
        ensure(
            isinstance(admin, str)
            and len(admin) >= 24
            and (await digest(auth)) == (await digest("Bearer " + admin)),
            403,
            "Access denied",
        )
        if path == "staff/compare":
            ensure(isinstance(b.get("url"), str))
            rows = db.run("SELECT * FROM watch WHERE url=?", b["url"])
            source = rows[0] if rows else None
            ensure(source and source.get("changed"), 404)
            return {
                "before": db.get("previous:" + b["url"]) or db.get("baseline:" + b["url"]),
                "after": db.get("excerpt:" + b["url"]) or source.get("hash"),
            }
        if path == "staff/ack":
            ensure(isinstance(b.get("url"), str) and isinstance(b.get("hash"), str))
            ensure(
                db.run(
                    "UPDATE watch SET changed=0 WHERE url=? AND hash=? AND failed=0 AND changed>0 RETURNING url",
                    b["url"],
                    b["hash"],
                ),
                409,
                "Source changed or unavailable. Reload before review.",
            )
            db.set("pending:" + b["url"], "")
            db.set("previous:" + b["url"], "")
            db.set("baseline:" + b["url"], "")
        if path == "staff/summary":
            ensure(isinstance(b.get("url"), str) and db.get("excerpt:" + b["url"]), 404)
            return {"summary": await summarize(env, db.get("excerpt:" + b["url"]))}
        if path == "staff/discover":
            await discover(db, True)
        elif path == "staff/approve":
            approve(db, b)
        else:
            ensure(path in ("staff/list", "staff/ack"), 404)
        query = "%" + str(b.get("query") or "")[:80] + "%"
        offset = b.get("offset") if isinstance(b.get("offset"), int) and b.get("offset") > 0 else 0
        return {
            "report": report(db),
            "rows": db.run(
                "SELECT * FROM candidates WHERE title LIKE ? OR url LIKE ? ORDER BY rules IS NULL DESC,title LIMIT 50 OFFSET ?",
                query,
                query,
                offset,
            ),
            "last": db.get("last"),
        }
    if path in ("register", "login"):
        limit(db, "auth" + ip, 15)
        alias = b.get("alias")
        proof_in = b.get("proof")
        ensure(
            isinstance(alias, str)
            and bool(ALIAS_RE.match(alias))
            and isinstance(proof_in, str)
            and bool(PROOF_RE.match(proof_in))
        )
        ident = await sec.sign("alias:" + alias)
        verifier = await sec.sign("password:" + ident + ":" + proof_in)
        if path == "register":
            count = db.run("SELECT count(*) n FROM accounts")[0]["n"]
            ensure(count < 100, 429, "Registration is currently at capacity")
            inserted = db.run(
                "INSERT OR IGNORE INTO accounts(id,verifier) VALUES(?,?) RETURNING id",
                ident,
                verifier,
            )
            ensure(inserted, 409, "Choose another alias")
        rows = db.run("SELECT * FROM accounts WHERE id=?", ident)
        row = rows[0] if rows else None
        ensure(row and row.get("verifier") == verifier, 401, "Check alias and password")
        return await session(db, env, sec, row)
    ensure(auth.startswith("Bearer "), 401, "Sign in again")
    token_hash = await digest(auth[7:])
    rows = db.run(
        "SELECT a.* FROM accounts a JOIN sessions s ON a.id=s.account WHERE token=? AND expires>?",
        token_hash,
        now,
    )
    row = rows[0] if rows else None
    ensure(row, 401, "Sign in again")
    if path == "read":
        try:
            return await readPrompt(db, env, row, b)
        except Problem as e:
            if e.code < 500:
                raise
            return {"audio": None, "fallback": "device", "offline": True}
    if path == "speech":
        return await transcribe(db, env, row, b)
    if path == "assistant":
        limit(db, "ai" + row["id"], 12)
        limit(db, "quota", 150, 86400000)
        return await converse()
    if path == "help":
        limit(db, "ai" + row["id"], 12)
        limit(db, "quota", 150, 86400000)
        saved = {}
        if row.get("vault"):
            try:
                saved = await sec.open(row["id"], row["vault"])
            except Exception:
                saved = {}
        result = await help(env, {**b, "known": list((saved.get("facts") or {}).keys())})
        if result.get("say") and b.get("voice") is True and env_get(env, "SARVAM_API_KEY"):
            try:
                result["audio"] = await speakFollowup(db, env, result["say"], b.get("lang"))
            except Exception:
                pass
        return result
    if path == "updates":
        if not row.get("vault") or row.get("checked") == b.get("checked"):
            return {"changed": False}
        return {
            "changed": True,
            "profile": await sec.open(row["id"], row["vault"]),
            "extras": reviewed(db),
            "checked": row.get("checked"),
            "due": row.get("due"),
        }
    if path == "seen":
        seen = b.get("seen")
        ensure(isinstance(seen, int) and not isinstance(seen, bool) and 0 < seen <= (row.get("checked") or 0))
        db.run(
            "INSERT INTO receipts VALUES(?,?) ON CONFLICT(account) DO UPDATE SET seen=max(seen,excluded.seen)",
            row["id"],
            seen,
        )
        return {"ok": True}
    if path == "save":
        limit(db, "save:" + row["id"], 20)
        facts = b.get("facts")
        extras = reviewed(db)
        ensure(
            isinstance(facts, dict)
            and (
                valid("age", facts.get("age"))
                or validFocus(facts.get("_focus"), extras)
            )
            and all(
                validFocus(v, extras)
                if k == "_focus"
                else (valid(k, v) or profileValue(k, v))
                for k, v in facts.items()
            )
            and (
                not facts.get("family")
                or not facts.get("children")
                or float(facts["children"]) < float(facts["family"])
            ),
            400,
            "Check age, household size and answers",
        )
        has_member = "member" in b
        member = b.get("member")
        ensure(
            not has_member
            or (isinstance(member, str) and not member.startswith("link:"))
            or bool(
                db.run(
                    "SELECT 1 FROM links WHERE requester=? AND target=? AND status='active'",
                    row["id"],
                    member[5:],
                )
            ),
            403,
            "Connect this account first",
        )
        if has_member:
            saved_result = await scan(db, sec, row, facts, now_ms(), member)
        else:
            saved_result = await scan(db, sec, row, facts, now_ms())
        if isinstance(member, str) and member.startswith("link:"):
            targets = db.run("SELECT * FROM accounts WHERE id=?", member[5:])
            target = targets[0] if targets else None
            if target and target["id"] != row["id"]:
                try:
                    await scan(db, sec, target, facts, now_ms(), "link:" + row["id"])
                except Exception:
                    pass
        return {**saved_result, "extras": reviewed(db)}
    if path == "rescan":
        limit(db, "rescan:" + row["id"], 6)
        ensure(row.get("vault"), 400, "Save answers first")
        return {**await scan(db, sec, row), "extras": reviewed(db)}
    if path == "test-push":
        ensure(row.get("subscription"), 400, "Enable push first")
        limit(db, "test:" + row["id"], 2, 600000)
        db.run("UPDATE accounts SET pending=1 WHERE id=?", row["id"])
        return {"ok": True}
    if path == "push":
        if not b.get("subscription"):
            db.run(
                "UPDATE accounts SET subscription=NULL,endpoint=NULL,pending=0 WHERE id=?",
                row["id"],
            )
        else:
            ensure(env_get(env, "VAPID_CONTACT"), 503)
            sub = subscription(b.get("subscription"))
            endpoint = await digest(sub["endpoint"])
            payload = await sec.seal("push:" + row["id"], sub)
            db.run(
                "UPDATE accounts SET subscription=NULL,endpoint=NULL,pending=0 WHERE endpoint=?",
                endpoint,
            )
            db.run(
                "UPDATE accounts SET subscription=?,endpoint=? WHERE id=?",
                payload,
                endpoint,
                row["id"],
            )
        return {"ok": True}
    if path in ("logout", "delete"):
        db.run(
            "DELETE FROM sessions WHERE account=?"
            if path == "delete"
            else "DELETE FROM sessions WHERE token=?",
            row["id"] if path == "delete" else token_hash,
        )
        if path == "delete":
            db.run("DELETE FROM receipts WHERE account=?", row["id"])
            db.run("DELETE FROM links WHERE requester=? OR target=?", row["id"], row["id"])
            db.run("DELETE FROM accounts WHERE id=?", row["id"])
        return {"ok": True}
    if path == "resume":
        return await session(db, env, sec, row)
    if path == "family/invite":
        limit(db, "invite:" + row["id"], 8, 3600000)
        ensure(isinstance(b.get("email"), str), 400, "Enter an email")
        handle = b["email"].strip().lower()
        is_email = "@" in handle
        ensure(
            (bool(EMAIL_RE.match(handle)) and len(handle) <= 254)
            if is_email
            else bool(HANDLE_RE.match(handle)),
            400,
            "Enter a valid email" if is_email else "Enter a valid username",
        )
        target = await sec.sign(("email:" if is_email else "alias:") + handle)
        ensure(target != row["id"], 400, "That is your own account")
        exists = db.run("SELECT id FROM accounts WHERE id=?", target)
        existing_rows = db.run(
            "SELECT status FROM links WHERE requester=? AND target=?",
            row["id"],
            target,
        )
        existing = existing_rows[0] if existing_rows else None
        if not existing:
            label = (
                await sec.seal("links:" + target, str(b.get("label"))[:80])
                if b.get("label")
                else ""
            )
            db.run(
                "INSERT INTO links VALUES(?,?,?,?,?,?)",
                row["id"],
                target,
                "pending",
                now,
                label,
                "",
            )
        return {
            "ok": True,
            "connected": bool(exists),
            "status": existing.get("status") if existing else "pending",
        }
    if path == "family/accept":
        ensure(isinstance(b.get("id"), str) and bool(LINK_ID_RE.match(b["id"])), 400, "Missing invitation")
        link = db.run(
            "SELECT target FROM links WHERE requester=? AND target=? AND status='pending'",
            b["id"],
            row["id"],
        )
        ensure(link, 404, "No pending invitation from that account")
        label = (
            await sec.seal("links:" + b["id"], str(b.get("label"))[:80])
            if b.get("label")
            else ""
        )
        db.run(
            "UPDATE links SET status='active',at=?,to_label=? WHERE requester=? AND target=?",
            now,
            label,
            b["id"],
            row["id"],
        )
        return {"ok": True}
    if path == "family/remove":
        ensure(isinstance(b.get("id"), str) and bool(LINK_ID_RE.match(b["id"])), 400, "Missing account")
        db.run(
            "DELETE FROM links WHERE (requester=? AND target=?) OR (requester=? AND target=?)",
            row["id"],
            b["id"],
            b["id"],
            row["id"],
        )
        return {"ok": True}
    ensure(False, 404)
