import re
from settings import CATALOG, QUESTIONS, PROFILEFIELDS, NUMERIC
from storage import check, now

CYCLE = 72 * 3600000


def slots(db, uid):
    rows = db.run(
        "SELECT requester AS id FROM links WHERE target=? AND status='active' UNION SELECT target AS id FROM links WHERE requester=? AND status='active'",
        uid,
        uid,
    )
    return ["self"] + ["link:" + r["id"] for r in rows]


def valid(k, v):
    if not isinstance(v, str):
        return False
    if k in NUMERIC:
        if not re.fullmatch(r"[0-9]{1,11}(?:\.[0-9]{1,2})?", v):
            return False
        return (
            k not in ("age", "children", "family")
            or float(v).is_integer()
            and (1 if k == "family" else 0) <= float(v) <= 125
        )
    if k in QUESTIONS:
        return v in ("1", "0")
    if k == "_discovery":
        return v == "1"
    if k not in PROFILEFIELDS:
        return False
    fields = PROFILEFIELDS[k]
    if len(fields) > 1:
        return v in fields[1]
    import unicodedata

    return (
        0 < len(v) <= 54
        and v == v.strip()
        and v[0].isalpha()
        and all(c in " .’'-" or unicodedata.category(c)[0] in "LM" for c in v)
    )


def validate(f, extras):
    check(isinstance(f, dict) and ("age" in f or "_focus" in f))
    for k, v in f.items():
        if k == "_focus":
            check(
                isinstance(v, str)
                and len(v) <= 3000
                and len(v.split("|")) <= 12
                and set(v.split("|")) <= {r["url"] for r in CATALOG + extras}
            )
        else:
            check(valid(k, v))
    if "family" in f and "children" in f:
        check(float(f["family"]) > float(f["children"]))


def evaluate(facts, extras):
    f = facts.copy()
    states = [f.get("_state"), f.get("_domicile")]
    if any(s and s != "Haryana" for s in states):
        f["resident"] = "0"
    elif all(states):
        f["resident"] = "1"
    if f.get("_work") == "Student" and f.get("_category") not in (None, "Other"):
        for c in ("SC", "ST"):
            f[c.lower() + "Student"] = str(int(f["_category"] == c))
    focused = f.get("_focus", "").split("|")
    broad = not f.get("_focus") or f.get("_discovery") == "1"
    found = []
    complete = True
    for i, r in enumerate(CATALOG + extras):
        if r["url"] not in focused:
            if not broad:
                continue
            if (
                "busRegular" in (r.get("rules") or {})
                and "busRegular" not in f
                and not (
                    f.get("_work") == "Student"
                    and f.get("_district", "").lower()
                    in ("jaipur", "जयपुर", "जयपूर", "જયપુર")
                )
            ):
                continue
            if i == 7 and f.get("solar") != "1":
                continue
            if (
                i in (8, 9)
                and f.get("postMatric") != "1"
                and f.get("_work") != "Student"
            ):
                continue
            if i == 10 and f.get("_work") != "Farmer" and f.get("farmland") != "1":
                continue
            if i == 11 and f.get("mhResident") != "1" and "Maharashtra" not in states:
                continue
        review = False
        if i == 0:
            rules = dict(
                age=(18, 125),
                woman=(1, 1),
                monthly=(0, 10000),
                kcc=(0, 50000),
                land=(0, 2.5),
                season=(0, 4.99),
                total=(0, 7.49),
                house=(0, 30),
            )
            rules.update(
                {
                    k: (0, 0)
                    for k in "lpg professional tax employee company vehicle equipment".split()
                }
            )
        elif i == 1:
            rules = dict(
                age=(60, 125), resident=(1, 1), annual=(0, 300000), pension=(0, 1e12)
            )
            pension = float(f.get("pension", 0))
            if 0 < pension < 3200:
                rules["retiree"] = (0, 1)
            review = pension >= 3200 or pension > 0 and f.get("retiree") != "1"
        else:
            rules = r["rules"]
        if any(k in f and not lo <= float(f[k]) <= hi for k, (lo, hi) in rules.items()):
            continue
        if not rules.keys() <= f.keys():
            complete = False
        elif not review:
            found.append(r)
    complete = complete or f.get("_discovery") == "1"
    return (found if complete else []), complete


async def scan(db, row, facts=None, member="self"):
    check(
        isinstance(member, str)
        and (member == "self" or re.fullmatch(r"link:[a-zA-Z0-9_-]{43}", member))
    )
    active = slots(db, row["id"])
    check(member in active, 403)
    t = now()
    extras = db.reviewed()
    if facts is not None:
        validate(facts, extras)
    previous = await db.open(row["id"], row["vault"]) if row.get("vault") else {}
    revisions = {
        x["owner"]: x["stamp"]
        for x in db.run(
            "SELECT owner,max(changed) stamp FROM watch WHERE changed>0 GROUP BY owner"
        )
    }
    data = dict(matches=[], inbox=[], complete=False)
    alert = facts is None and 0 < (row.get("due") or 0) <= t
    for slot in active:
        old = previous if slot == "self" else previous.get("members", {}).get(slot, {})
        f = facts if slot == member and facts is not None else old.get("facts")
        if not f:
            continue
        matches, complete = evaluate(f, extras)
        saved = dict(facts=f, complete=complete, matches=[], inbox=[])
        notices = {a["url"]: a for a in old.get("inbox", [])}
        for r in matches:
            url = r["url"]
            rev = url + "#" + str(r["rev"])
            if url in revisions:
                rev += "@" + str(revisions[url])
            saved["matches"].append(rev)
            if rev not in old.get("matches", []):
                alert = True
                notices[url] = dict(
                    title=r["title"], url=url, at=t, sourceChange=url in revisions
                )
            if url in notices:
                saved["inbox"].append(notices[url])
        saved["inbox"] = sorted(saved["inbox"], key=lambda a: -a["at"])[:20]
        if slot == "self":
            data = saved
        else:
            data.setdefault("members", {})[slot] = saved
    payload = await db.seal(row["id"], data)
    check(active == slots(db, row["id"]), 409)
    check(
        db.one(
            "UPDATE accounts SET vault=?,checked=?,due=?,pending=CASE WHEN ? AND subscription IS NOT NULL THEN 1 ELSE pending END WHERE id=? AND coalesce(vault,'')=? RETURNING id",
            payload,
            t,
            t + CYCLE,
            int(alert),
            row["id"],
            row.get("vault") or "",
        ),
        409,
        "Profile changed. Sign in again.",
    )
    return dict(data, checked=t, due=t + CYCLE, extras=extras)
