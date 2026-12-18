"""Python port of src/services/catalog.ts, profile.ts, prompts.ts and rules helpers."""

import json
import os
import re
import unicodedata

try:
    from .data import DATA
except ImportError:  # pragma: no cover - Worker runtime loads modules flat
    from data import DATA

langs = DATA["langs"]
names = DATA["names"]
labels = DATA["labels"]
dates = DATA.get("dates", [])
schemes = DATA["schemes"]
portals = DATA["portals"]
sources = DATA.get("sources", [])
questions = DATA["questions"]
numeric = DATA["numeric"]
extras = DATA["extras"]
states = DATA["states"]
profileFields = DATA["profileFields"]
profileKeys = DATA.get("profileKeys", [])


def translate(lang):
    def pick(text):
        parts = str(text).split("|")
        index = lang if isinstance(lang, int) and 0 <= lang < len(parts) else 0
        return parts[index] or parts[0]

    return pick


def tr(text, lang):
    return translate(lang)(text)


_INTRO = {
    "skipped": "Return to skipped questions.|छोड़े सवाल पूरे करें।|वगळलेले प्रश्न पूर्ण करा.|છોડેલા પ્રશ્નો પૂરા કરો.",
    "documents": "Let’s check your documents.|दस्तावेज़ जाँचें।|कागदपत्रे तपासूया.|દસ્તાવેજ તપાસો.",
    "complete": "Your screening is complete.|आपकी जाँच पूरी हुई।|तपासणी पूर्ण झाली.|તમારી તપાસ પૂર્ણ થઈ.",
    "possible": "Potential match.|संभावित पात्रता।|संभाव्य पात्रता.|સંભવિત પાત્રતા.",
    "excluded": "Exclusion found.|अपात्रता की शर्त।|अपात्रतेची अट.|બાકાત રાખવાની શરત.",
    "review": "Manual review needed.|मानव समीक्षा आवश्यक है।|पडताळणी आवश्यक आहे.|સમીક્ષા જરૂરી છે.",
    "situation": "Tell me about your situation. What would you like help with?|अपनी स्थिति बताइए। किस मदद की ज़रूरत है?|तुमची परिस्थिती सांगा. काय मदत हवी आहे?|તમારી પરિસ્થિતિ જણાવો. કઈ મદદ જોઈએ છે?",
    "age": "How old are you?|आपकी उम्र कितनी है?|तुमचे वय किती आहे?|તમારી ઉંમર કેટલી છે?",
    "woman": "Is the applicant a woman?|क्या आवेदक महिला हैं?|अर्जदार महिला आहे का?|અરજદાર મહિલા છે?",
    "resident": "Do you live in Haryana and have Haryana domicile?|क्या आप हरियाणा में रहते हैं और वहाँ के मूल निवासी हैं?|तुम्ही हरियाणात राहता आणि तिथले अधिवासी आहात का?|શું તમે હરિયાણામાં રહો છો અને ત્યાંના મૂળ નિવાસી છો?",
    "lpg": "Does anyone in your household already have an LPG connection?|क्या आपके परिवार में किसी के पास LPG कनेक्शन है?|घरी कुणाकडे LPG जोडणी आहे का?|ઘરમાં કોઈની પાસે LPG કનેક્શન છે?",
    "monthly": "What does the highest earner in your household make per month, in rupees?|घर में सबसे अधिक कमाने वाले की मासिक आय कितनी है?|घरातील सर्वाधिक मासिक कमाई किती आहे?|ઘરમાં સૌથી વધુ માસિક કમાણી કેટલી છે?",
    "pension": "How much monthly pension or annuity do you receive? Say zero if none.|मासिक पेंशन या वार्षिकी कितनी है? नहीं मिलती तो शून्य कहें।|दरमहा किती पेन्शन मिळते? नसल्यास शून्य सांगा.|દર મહિને કેટલું પેન્શન મળે છે? ન મળે તો શૂન્ય કહો.",
    "kcc": "What is your Kisan Credit Card limit in rupees? Say zero if none.|किसान क्रेडिट कार्ड की सीमा कितने रुपये है? नहीं है तो शून्य कहें।|किसान क्रेडिट कार्डची मर्यादा किती रुपये आहे? नसल्यास शून्य सांगा.|કિસાન ક્રેડિટ કાર્ડની મર્યાદા કેટલા રૂપિયા છે? ન હોય તો શૂન્ય કહો.",
    "annual": "What is your total yearly income including your spouse’s income?|आपकी और जीवनसाथी की कुल सालाना आय क्या है?|जोडीदारासह वार्षिक उत्पन्न किती आहे?|જીવનસાથી સાથે તમારી વાર્ષિક આવક કેટલી છે?",
}


def questionText(key, l):
    text = _INTRO.get(key)
    if text is None:
        text = questions.get(key)
    return tr(text, l) if text else ""


_NUM_RE = re.compile(r"^\d{1,11}(\.\d{1,2})?$")
_ADD_NUM_RE = re.compile(r"^\d+(\.\d{1,2})?$")


def valid(k, v):
    if k not in questions or not isinstance(v, str):
        return False
    if k not in numeric:
        return v == "0" or v == "1"
    if not _NUM_RE.match(v):
        return False
    if k in ("age", "family", "children"):
        try:
            num = float(v)
        except ValueError:
            return False
        if int(num) != num or num > 125:
            return False
        if k == "family" and not num > 0:
            return False
    return True


def profileValue(k, v):
    if k == "_discovery":
        return v == "1"
    if k not in profileFields or not isinstance(v, str):
        return False
    spec = profileFields[k]
    options = spec[1] if len(spec) > 1 and spec[1] is not None else None
    if options:
        return v in options
    if v.strip() != v or not (1 <= len(v) <= 54):
        return False
    first = v[0]
    if unicodedata.category(first)[0] != "L":
        return False
    for ch in v[1:]:
        cat = unicodedata.category(ch)
        if cat[0] in ("L", "M") or ch in " .’-'-":
            continue
        return False
    return True


def residence(f):
    state = f.get("_state")
    domicile = f.get("_domicile")
    if any(x and x != "Haryana" for x in (state, domicile)):
        return "0"
    if state == "Haryana" and domicile == "Haryana":
        return "1"
    return f.get("resident")


def _number_of(f, key):
    value = f.get(key)
    if value is None:
        return float("nan")
    try:
        return float(value)
    except (TypeError, ValueError):
        return float("nan")


def assess(f, ident, version=2):
    rows = []

    def add(key, rule, ok, ref=""):
        x = f.get(key)
        if rule in ("?", "Y", "N"):
            is_valid = x in ("0", "1")
        else:
            is_valid = (
                isinstance(x, str)
                and bool(_ADD_NUM_RE.match(x))
                and float(x) < 1e12
                and (
                    key != "age"
                    or (
                        float(x) <= 125
                        and float(x).is_integer()
                    )
                )
            )
        num = 0.0
        if is_valid:
            try:
                num = float(x)
            except (TypeError, ValueError):
                num = float("nan")
        rows.append(
            {"key": key, "rule": rule, "pass": ok(num) if is_valid else None, "ref": ref}
        )

    review = False
    amount = 0
    if ident == 0:
        add("age", "≥ 18", lambda x: x >= 18)
        add("woman", "Y", bool)
        add("lpg", "N", lambda x: not x, "§13")
        add("monthly", "≤ 10000", lambda x: x <= 10000, "§1")
        add("professional", "N", lambda x: not x, "§2")
        add("tax", "N", lambda x: not x, "§3")
        add("employee", "N", lambda x: not x, "§4")
        add("company", "N", lambda x: not x, "§5")
        add("kcc", "≤ 50000", lambda x: x <= 50000, "§6")
        add("land", "≤ 2.5", lambda x: x <= 2.5, "§7")
        add("season", "< 5", lambda x: x < 5, "§8")
        add("total", "< 7.5", lambda x: x < 7.5, "§9")
        add("house", "≤ 30", lambda x: x <= 30, "§10")
        add("vehicle", "N", lambda x: not x, "§11")
        add("equipment", "N", lambda x: not x, "§12")
    else:
        add("age", "≥ 60", lambda x: x >= 60)
        add("resident", "Y", bool)
        cap = 300000 if version else 200000
        add("annual", "≤ " + str(cap), lambda x: x <= cap, "05.04.23")
        add("pension", "≥ 0", lambda x: x >= 0)
        pension = _number_of(f, "pension")
        if pension > 0:
            review = True
            if version == 2 and pension < 3200:
                add("retiree", "?", lambda x: True, "08.07.24")
                if f.get("retiree") == "1":
                    review = False
                    amount = round(3200 - pension, 2)
    missing = [r for r in rows if r["pass"] is None]
    if any(r["pass"] is False for r in rows):
        status = "excluded"
    elif missing:
        status = "missing"
    elif review:
        status = "review"
    else:
        status = "possible"
    return {
        "rows": rows,
        "status": status,
        "missing": missing,
        "amount": amount if status == "possible" else 0,
    }


def resolved(f):
    nxt = dict(f)
    state = residence(f)
    if state:
        nxt["resident"] = state
    if f.get("_work") == "Student" and f.get("_category") and f.get("_category") != "Other":
        nxt["scStudent"] = "1" if f.get("_category") == "SC" else "0"
        nxt["stStudent"] = "1" if f.get("_category") == "ST" else "0"
    return nxt


def screen(inp, extra_extras=None):
    f = resolved(inp)
    rows = []
    for i, title in enumerate(schemes):
        rows.append(
            {
                "title": title,
                "url": portals[i],
                "status": assess(f, i)["status"],
                "rev": 1,
            }
        )
    all_extras = list(extras) + list(extra_extras or [])
    for x in all_extras:
        tests = []
        for k, pair in (x.get("rules") or {}).items():
            rules = f.get(k)
            if not valid(k, rules):
                tests.append(None)
            else:
                tests.append(float(pair[0]) <= float(rules) <= float(pair[1]))
        if False in tests:
            status = "excluded"
        elif None in tests:
            status = "missing"
        else:
            status = "possible"
        row = dict(x)
        row["status"] = status
        rows.append(row)
    return rows


def assessment(inp, extra_extras=None):
    f = resolved(inp)
    focus = f.get("_focus")
    targets = str(focus).split("|") if focus else None
    rows = []
    for i, row in enumerate(screen(f, extra_extras)):
        item = dict(row)
        item["i"] = i
        if targets:
            keep = row["url"] in targets
        elif "busRegular" in (row.get("rules") or {}):
            keep = "busRegular" in f or (f.get("_work")=="Student" and f.get("_district","").lower() in ("jaipur","जयपुर","जयपूर","જયપુર"))
        elif i == 10:
            keep = f.get("_work") == "Farmer" or f.get("farmland") == "1"
        elif i == 11:
            keep = (
                f.get("mhResident") == "1"
                or f.get("_state") == "Maharashtra"
                or f.get("_domicile") == "Maharashtra"
            )
        elif i == 7:
            keep = f.get("solar") == "1"
        elif i in (8, 9):
            keep = f.get("postMatric") == "1" or f.get("_work") == "Student"
        else:
            keep = True
        if keep:
            rows.append(item)
    needed = []
    seen = set()
    for row in rows:
        if row["status"] != "missing":
            continue
        if row["i"] < 2:
            for item in assess(f, row["i"])["missing"]:
                if item["key"] not in seen:
                    seen.add(item["key"])
                    needed.append(item["key"])
        else:
            for key in (row.get("rules") or {}).keys():
                if not valid(key, f.get(key)) and key not in seen:
                    seen.add(key)
                    needed.append(key)
    complete = len(rows) > 0 and (len(needed) == 0 or f.get("_discovery") == "1")
    return {
        "suggestions": [r for r in rows if r["status"] in ("missing", "review")] if complete else [],
        "needed": needed,
        "complete": complete,
        "matches": [r for r in rows if r["status"] == "possible"] if complete else [],
        "manual": bool(complete and any(r["status"] == "review" for r in rows)),
    }


def validFocus(value, extra_extras=None):
    if not isinstance(value, str) or not value or len(value) > 3000:
        return False
    allowed = {row["url"] for row in screen({}, extra_extras)}
    targets = value.split("|")
    return len(targets) <= 12 and all(url in allowed for url in targets)


def monitoring(f, extra_extras=None):
    if f.get("_discovery") != "1" or not f.get("_focus"):
        return assessment(f, extra_extras)
    all_f = dict(f)
    all_f.pop("_focus", None)
    broad = assessment(all_f, extra_extras)
    focused = assessment(f, extra_extras)
    combined = {}
    for row in list(broad["matches"]) + list(focused["matches"]):
        combined[row["url"]] = row
    result = dict(broad)
    result["matches"] = list(combined.values())
    return result
