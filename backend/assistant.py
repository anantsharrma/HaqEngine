import js, re, json, base64
from storage import check, binary, obj
from settings import SYSTEM, CATALOG, QUESTIONS, PROFILEFIELDS, NUMERIC, PROMPTS
from eligibility import valid
from network import post
from fastapi.responses import Response

LANG = ["en-IN", "hi-IN", "mr-IN", "gu-IN"]


def language(b):
    l = b.get("lang")
    check(type(l) == int and l in range(4))
    return l


def headers(db):
    check(db.var("SARVAM_API_KEY"), 503, "Cloud voice unavailable")
    return {"api-subscription-key": db.var("SARVAM_API_KEY")}


async def speech(db, b, uid):
    l = language(b)
    mime = b.get("mime")
    audio = b.get("audio")
    check(
        mime in ["audio/webm", "audio/mp4", "audio/ogg", "audio/wav"]
        and isinstance(audio, str)
        and 16 <= len(audio) <= 900000
    )
    try:
        data = base64.b64decode(audio, validate=True)
    except ValueError:
        check(False)
    db.limit("speech:" + uid, 8)
    db.limit("speech-budget", 250, 86400000)
    form = js.FormData.new()
    form.append(
        "file",
        js.Blob.new(obj([binary(data)]), obj(dict(type=mime))),
        "voice." + mime.split("/")[1],
    )
    for k, v in dict(
        model="saaras:v4", mode="transcribe", language_code="unknown"
    ).items():
        form.append(k, v)
    result = await post(
        "https://api.sarvam.ai/speech-to-text", headers(db), form, 20000
    )
    text = result.get("transcript")
    check(
        isinstance(text, str) and text.strip(),
        422,
        "We could not hear that clearly. Please say it again.",
    )
    code = result.get("language_code")
    if code in LANG and any(c.isalpha() for c in text):
        l = LANG.index(code)
    return dict(transcript=text.strip()[:500], lang=l)


async def speak(db, text, l):
    db.limit("read-budget", 600, 86400000)
    value = await post(
        "https://api.sarvam.ai/text-to-speech",
        headers(db),
        dict(text=text, language_code=LANG[l], model="bulbul:v3", speaker="shubh"),
    )
    data = value["audios"][0]
    check(isinstance(data, str) and 0 < len(data) < 1800000, 503)
    return dict(audio=data)


async def read(db, b, uid):
    l = language(b)
    field = b.get("field")
    check(isinstance(field, str) and field in PROMPTS)
    db.limit("read:" + uid, 48)
    return await speak(db, PROMPTS[field][l], l)


async def audio_response(db, req):
    field = req.query_params.get("field")
    lang = req.query_params.get("lang")
    check(req.headers.get("sec-fetch-site") not in ("cross-site", "same-site"), 403)
    check(lang in ("0", "1", "2", "3") and field in PROMPTS)
    l = int(lang)
    text = PROMPTS[field][l]
    key = "voice-v1:" + lang + ":" + field
    audio = db.get(key)
    if not audio or db.get(key + ":text") != text:
        audio = (await read(db, dict(field=field, lang=l), "public-" + lang))["audio"]
        if len(audio) < 1500000:
            db.put(key, audio)
            db.put(key + ":text", text)
    data = base64.b64decode(audio)
    h = {
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
    }
    part = req.headers.get("range")
    if not part:
        return Response(data, media_type="audio/wav", headers=h)
    match = re.fullmatch(r"bytes=([0-9]+)-([0-9]*)", part)
    check(match, 416)
    start = int(match[1])
    end = min(int(match[2]) if match[2] else len(data) - 1, len(data) - 1)
    check(start <= end, 416)
    h["Content-Range"] = f"bytes {start}-{end}/{len(data)}"
    return Response(data[start : end + 1], 206, media_type="audio/wav", headers=h)


async def generate(db, system, prompt, structured=True):
    check(db.var("GEMINI_API_KEY"), 503, "Gemini unavailable")
    config = dict(temperature=0, maxOutputTokens=1000)
    if structured:
        config["responseMimeType"] = "application/json"
    result = await post(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",
        {"x-goog-api-key": db.var("GEMINI_API_KEY")},
        dict(
            systemInstruction={"parts": [{"text": system}]},
            contents=[
                {
                    "role": "user",
                    "parts": [{"text": json.dumps(prompt, ensure_ascii=False)}],
                }
            ],
            generationConfig=config,
        ),
        15000,
    )
    candidate = result["candidates"][0]
    check(candidate["finishReason"] == "STOP", 503)
    out = "".join(
        p.get("text", "") for p in candidate["content"]["parts"] if not p.get("thought")
    )
    return json.loads(out) if structured else out[:3000]


def safe(s, n=100):
    if not isinstance(s, str) or re.search(
        r"(?:\d[\s-]*){7}|@|https?:|[a-z]{5}\d{4}[a-z]|aadhaar|aadhar|phone number|address|password|otp|account number|आधार|मोबाइल नंबर|पासवर्ड|આધાર|સરનામું|[<>|]",
        s,
        re.I,
    ):
        return ""
    return s.strip()[:n]


def phrases(xs):
    if not isinstance(xs, list):
        return []
    return list(dict.fromkeys(safe(x) for x in xs if safe(x)))[:6]


async def assistant(db, b):
    from sources import search

    db.limit("quota", 150, 86400000)
    l = language(b)
    field = b.get("field")
    text = b.get("message")
    check(isinstance(field, str) and (field == "situation" or field in QUESTIONS))
    check(
        isinstance(text, str)
        and 0 < len(text) <= 500
        and text.strip()
        and not re.search(r"(?:\d[\s-]*){9}|@|https?:|[a-z]{5}\d{4}[a-z]", text, re.I),
        400,
        "Omit IDs and contact details",
    )
    rows = (CATALOG + db.reviewed())[:60]

    def keys(name):
        items = b.get(name, [])
        return (
            [k for k in items if isinstance(k, str) and k in QUESTIONS][:40]
            if isinstance(items, list)
            else []
        )

    location = {
        k: opts[0].split("|")[0]
        for k, opts in PROFILEFIELDS.items()
        if k in ("_state", "_district", "_area", "_home", "_domicile", "_work")
    }
    language_name = ["English", "Hindi", "Marathi", "Gujarati"][l]
    prompt = dict(
        locationFields=location,
        canonicalStateNames=PROFILEFIELDS["_state"][1],
        workOptions=PROFILEFIELDS["_work"][1],
        previousQuestion=safe(b.get("previousQuestion"), 200),
        alreadyAnswered=keys("known"),
        alreadyAsked=keys("asked")[-12:],
        currentNeeds=phrases(b.get("context")),
        catalogue=[
            dict(
                id=i,
                title=r["title"].split("|")[0],
                criteria=list(r.get("rules", {})),
                selected=r["url"] in str(b.get("focus", "")).split("|"),
            )
            for i, r in enumerate(rows)
        ],
        currentQuestion=field,
        remainingTopics=keys("topics"),
        language=language_name,
        fields={k: v.split("|")[0] for k, v in QUESTIONS.items()},
        numeric=NUMERIC,
        utterance=text,
    )
    x = await generate(
        db,
        SYSTEM
        + " For travel to school or college by Jaipur city bus, target the JCTSL concession in catalogue. Leave busRegular, busService, busRoute, busDistance and busDay unanswered unless explicit. Do not guess the operator, exact distance from a range, or holiday status. "
        + " Ask your follow-up in "
        + language_name
        + ". Use everyday spoken words, short sentences and the script of that language. Understand code-switching and Romanised Indian languages. Explain unfamiliar terms simply. Keep JSON keys and canonical location and work values unchanged.",
        prompt,
    )
    facts = {
        k: v
        for k, v in (x.get("facts") or {}).items()
        if k not in ["scStudent", "stStudent", "ladkiClear", "kisanClear"]
        and (k in QUESTIONS or k in location)
        and valid(k, v)
    }
    targets = list(
        dict.fromkeys(
            rows[i]["url"]
            for i in (x.get("targets") or [])
            if type(i) == int and 0 <= i < len(rows)
        )
    )[:12]
    scope = x.get("scope")
    if scope not in ("general", "clarify", "focused", "uncovered"):
        scope = "general"
    if scope == "uncovered" and targets:
        scope = "focused"
    topic = (
        x.get("nextTopic") if x.get("nextTopic") in prompt["remainingTopics"] else None
    )
    question = (
        safe(x.get("question") or x.get("clarification"), 190)
        if topic or scope in ("clarify", "uncovered")
        else ""
    )
    interrupted = field == "situation" and (
        x.get("ambiguousAccess") is True
        or re.search(
            r"(?:nahi+n?|nhi|nai)\s+(?:aa|a |mil|pahunch)|नहीं (?:आ|मिल)|मिळत नाही|येत नाही|મળત[ુીા]ં? નથી|આવત[ુીા]ં? નથી|stopped (?:coming|working|arriving)|not (?:getting|receiving|arriving|coming)|hasn.t arrived|never arrived|no longer receiv",
            text,
            re.I,
        )
    )
    if interrupted and (scope != "clarify" or not question):
        scope = "clarify"
        question = [
            "Are you seeking first access, or did an existing service stop?",
            "क्या आपको पहली बार यह सुविधा चाहिए या पहले मिलती थी और अब बंद हो गई है?",
            "तुम्हाला ही सेवा पहिल्यांदा हवी आहे की आधी मिळायची आणि आता बंद झाली आहे?",
            "શું તમને આ સેવા પહેલી વાર જોઈએ છે કે પહેલાં મળતી હતી અને હવે બંધ થઈ ગઈ છે?",
        ][l]
    if scope == "clarify":
        facts = {k: v for k, v in facts.items() if k in NUMERIC or k in location}
        targets = []
    if (
        question
        and l
        and not re.search(
            r"[\u0a80-\u0aff]" if l == 3 else r"[\u0900-\u097f]", question
        )
    ):
        question = (
            PROMPTS[topic][l]
            if topic and scope != "clarify"
            else PROMPTS["situation"][l]
        )
    gaps = phrases(x.get("uncovered"))
    needs = phrases(x.get("needs"))
    terms = phrases(x.get("searchTerms"))
    result = dict(
        facts=facts,
        targets=targets,
        scope=scope,
        needs=needs,
        uncovered=gaps,
        nextTopic=topic,
        question=question,
        searchTerms=terms,
        search=search(db, terms + gaps + needs) if scope == "uncovered" or gaps else [],
    )
    if question and b.get("voice") is True and db.var("SARVAM_API_KEY"):
        try:
            result["audio"] = await speak(db, question, l)
        except Exception:
            pass
    return result


async def help_user(db, b):
    screens = ("interview", "documents", "alerts", "schemes")
    l = language(b)
    message = safe(b.get("message"), 500)
    check(message and b.get("screen") in screens)
    db.limit("quota", 150, 86400000)
    answer = await generate(
        db,
        "Explain HaqEngine use briefly in the specified language. Interview collects facts, schemes lists potential matches after review, documents are checked on device, alerts show updates. Never promise approval or request identifiers. Return JSON with say and optional go only on an explicit navigation request.",
        dict(message=message, screen=b["screen"], screens=screens, language=LANG[l]),
    )
    say = safe(answer.get("say"), 500)
    check(say, 503)
    result = dict(say=say)
    if answer.get("go") in screens:
        result["go"] = answer["go"]
    if b.get("voice") is True and db.var("SARVAM_API_KEY"):
        try:
            result.update(await speak(db, say, l))
        except Exception:
            pass
    return result
