import re
from storage import check, now
from eligibility import scan
from identity import email_valid


async def unlink(db, uid, peer):
    db.run(
        "DELETE FROM links WHERE (requester=? AND target=?) OR (requester=? AND target=?)",
        uid,
        peer,
        peer,
        uid,
    )
    for account, other in ((uid, peer), (peer, uid)):
        row = db.one("SELECT * FROM accounts WHERE id=?", account)
        if row.get("vault"):
            data = await db.open(account, row["vault"])
            if "link:" + other in data.get("members", {}):
                await scan(db, row)


async def family(db, row, path, b):
    uid = row["id"]
    peer = b.get("id")
    label = b.get("label", "")
    check(isinstance(label, str) and len(label) <= 80)
    if path == "family/invite":
        db.limit("invite:" + uid, 8, 3600000)
        handle = b.get("email")
        check(isinstance(handle, str))
        handle = handle.strip().lower()
        email = "@" in handle
        check(
            email_valid(handle) if email else re.fullmatch("[a-z0-9_-]{3,32}", handle)
        )
        peer = db.sign(("email:" if email else "alias:") + handle)
        check(peer != uid)
        sealed = await db.seal("links:" + peer, label) if label else ""
        check(db.one("SELECT id FROM accounts WHERE id=?", uid), 401)
        if not db.one("SELECT 1 FROM links WHERE requester=? AND target=?", peer, uid):
            db.run(
                "INSERT OR IGNORE INTO links VALUES(?,?,?,?,?,?)",
                uid,
                peer,
                "pending",
                now(),
                sealed,
                "",
            )
        return dict(
            ok=True,
            status="pending",
        )
    check(
        isinstance(peer, str)
        and re.fullmatch("[a-zA-Z0-9_-]{43}", peer)
        and peer != uid
    )
    if path == "family/accept":
        sealed = await db.seal("links:" + peer, label) if label else ""
        check(
            db.one(
                "UPDATE links SET status='active',at=?,to_label=? WHERE requester=? AND target=? AND status='pending' RETURNING target",
                now(),
                sealed,
                peer,
                uid,
            ),
            404,
        )
    elif path == "family/remove":
        check(
            db.one(
                "SELECT 1 FROM links WHERE (requester=? AND target=?) OR (requester=? AND target=?)",
                uid,
                peer,
                peer,
                uid,
            ),
            404,
        )
        await unlink(db, uid, peer)
    else:
        check(False, 404)
    return dict(ok=True)
