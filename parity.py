"""FastAPI parity backend for HaqEngine with SQLite migrations and provider fallbacks."""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from datetime import datetime, timezone

import httpx
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, Response

router = APIRouter()
SESSION_DAYS = 30
SCHEME_DAY = 86400000

MIGRATIONS = [
    (
        1,
        """
        CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,alias TEXT UNIQUE,verifier TEXT,
          email TEXT,salt TEXT,vault TEXT,checked INTEGER DEFAULT 0,due INTEGER DEFAULT 0,
          pending INTEGER DEFAULT 0,subscription TEXT,endpoint TEXT,failed INTEGER DEFAULT 0,created INTEGER);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,account TEXT,expires INTEGER,created INTEGER);
        CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT);
        CREATE TABLE IF NOT EXISTS candidates(url TEXT PRIMARY KEY,title TEXT,rules TEXT,rev INTEGER DEFAULT 1);
        CREATE TABLE IF NOT EXISTS limits(key TEXT PRIMARY KEY,hits INTEGER,expires INTEGER);
        CREATE TABLE IF NOT EXISTS challenges(email TEXT PRIMARY KEY,code TEXT,expires INTEGER,attempts INTEGER);
        CREATE TABLE IF NOT EXISTS links(id TEXT PRIMARY KEY,owner TEXT,email TEXT,token TEXT,accepted INTEGER DEFAULT 0,created INTEGER);
        CREATE TABLE IF NOT EXISTS watch(url TEXT PRIMARY KEY,owner TEXT,kind TEXT,hash TEXT,
          changed INTEGER DEFAULT 0,checked INTEGER DEFAULT 0,due INTEGER DEFAULT 0,failed INTEGER DEFAULT 0);
        """,
    ),
    (
        2,
        """
        CREATE TABLE IF NOT EXISTS receipts(id TEXT PRIMARY KEY,account TEXT,kind TEXT,created INTEGER);
        CREATE INDEX IF NOT EXISTS sessions_account ON sessions(account);
        CREATE INDEX IF NOT EXISTS links_owner ON links(owner);
        CREATE INDEX IF NOT EXISTS candidates_rules ON candidates(rules);
        """,
    ),
]


def now_ms():
    return int(time.time() * 1000)


def db_path():
    return os.getenv("PARITY_DB_PATH", "parity.db")


def connect():
    conn = sqlite3.connect(db_path(), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def migrate():
    with connect() as conn:
        conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY,applied INTEGER)")
        done = {r[0] for r in conn.execute("SELECT version FROM schema_migrations")}
        for version, sql in MIGRATIONS:
            if version in done:
                continue
            conn.executescript(sql)
            conn.execute("INSERT INTO schema_migrations VALUES(?,?)", (version, now_ms()))


def err(status, message):
    return JSONResponse({"error": message}, status_code=status)


def b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def digest(value):
    return b64(hashlib.sha256(value.encode()).digest())


def profile_key():
    raw = os.getenv("PROFILE_KEY", "")
    if not raw:
        raise RuntimeError("PROFILE_KEY not configured")
    try:
        key = base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4))
    except Exception:
        key = raw.encode()
    return hashlib.sha256(key).digest()


def sign(value):
    return b64(hmac.new(profile_key(), value.encode(), hashlib.sha256).digest())


def seal(obj, aad):
    nonce = secrets.token_bytes(12)
    data = AESGCM(profile_key()).encrypt(nonce, json.dumps(obj).encode(), aad.encode())
    return b64(nonce + data)


def unseal(value, aad):
    raw = base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))
    return json.loads(AESGCM(profile_key()).decrypt(raw[:12], raw[12:], aad.encode()))


def limit(conn, key, max_hits, window=60000):
    t = now_ms()
    row = conn.execute("SELECT hits,expires FROM limits WHERE key=?", (key,)).fetchone()
    if not row or row["expires"] <= t:
        conn.execute("INSERT OR REPLACE INTO limits VALUES(?,?,?)", (key, 1, t + window))
        return True
    if row["hits"] >= max_hits:
        return False
    conn.execute("UPDATE limits SET hits=hits+1 WHERE key=?", (key,))
    return True


# ---------- rules and catalog port ----------

LANGS = ["en-IN", "hi-IN", "mr-IN", "gu-IN"]
LABELS = {
    "age": "Age in years|आयु (वर्ष)|वय (वर्षे)|ઉંમર (વર્ષ)",
    "woman": "Woman applicant|महिला आवेदक|महिला अर्जदार|મહિલા અરજદાર",
    "lpg": "Household already has LPG|परिवार में गैस कनेक्शन है|कुटुंबात गॅस जोडणी आहे|પરિવારમાં ગેસ કનેક્શન છે",
    "monthly": "Highest individual monthly earnings ₹|सदस्यों में सबसे अधिक मासिक आय ₹|सदस्यांपैकी सर्वाधिक मासिक कमाई ₹|સભ્યોમાં સૌથી વધુ માસિક કમાણી ₹",
    "professional": "Professional tax payer|व्यवसाय करदाता|व्यवसाय करदाता|વ્યવસાય કરદાતા",
    "tax": "Income tax payer|आयकर दाता|आयकरदाता|આવકવેરો ભરે છે",
    "employee": "Current government employee|वर्तमान सरकारी कर्मचारी|सध्या सरकारी कर्मचारी|હાલ સરકારી કર્મચારી",
    "company": "Registered non-farm enterprise|पंजीकृत गैर-कृषि उद्यम|नोंदणीकृत बिगरशेती उद्योग|નોંધાયેલ બિનખેતી ઉદ્યોગ",
    "kcc": "Kisan credit limit ₹ (none = 0)|किसान क्रेडिट सीमा ₹ (नहीं तो 0)|किसान क्रेडिट मर्यादा ₹ (नसल्यास 0)|કિસાન ક્રેડિટ મર્યાદા ₹ (ન હોય તો 0)",
    "land": "Irrigated acres with one irrigation device|एक सिंचाई साधन सहित सिंचित एकड़|एका साधनाने सिंचित एकर|એક સાધન સાથે સિંચિત એકર",
    "season": "Irrigated acres for 2+ crop seasons|दो या अधिक फसल मौसम के सिंचित एकड़|दोन किंवा अधिक हंगाम सिंचित एकर|બે કે વધુ ઋતુમાં સિંચિત એકર",
    "total": "Acres with at least one irrigation device|कम से कम एक सिंचाई साधन सहित एकड़|किमान एक सिंचन साधन असलेले एकर|ઓછામાં ઓછા એક સિંચાઈ સાધન સાથે એકર",
    "house": "Owned home carpet m² excluding government schemes|सरकारी योजना छोड़कर अपना घर, कारपेट वर्ग मी.|शासकीय घर वगळून स्वतःचे घर, चौरस मी.|સરકારી ઘર સિવાય પોતાનું ઘર, ચો.મી.",
    "vehicle": "Motorized 3/4 wheeler or fishing boat|मोटर तिपहिया, चौपहिया या मछली पकड़ने की नाव|मोटार तीन/चारचाकी किंवा मासेमारी नौका|મોટર ત્રણ/ચાર પૈડાનું વાહન અથવા માછીમારી હોડી",
    "equipment": "Mechanized 3/4 wheel farm equipment|तीन/चार पहिया कृषि मशीन|तीन/चार चाकी कृषी यंत्र|ત્રણ/ચાર પૈડાનું કૃષિ યંત્ર",
    "resident": "Haryana resident and domicile|हरियाणा निवासी और मूल निवास|हरियाणा रहिवासी व अधिवास|હરિયાણા નિવાસી અને મૂળ વતની",
    "annual": "Combined annual income with spouse ₹|पति-पत्नी की कुल वार्षिक आय ₹|जोडीदारासह वार्षिक उत्पन्न ₹|દંપતીની કુલ વાર્ષિક આવક ₹",
    "pension": "Monthly pension or annuity ₹ (none = 0)|मासिक पेंशन या वार्षिकी ₹ (नहीं तो 0)|मासिक पेन्शन वा वार्षिकी ₹ (नसल्यास 0)|માસિક પેન્શન અથવા વાર્ષિકી ₹ (ન હોય તો 0)",
    "retiree": "Retired from government, local/statutory body or government-owned and controlled organization|सरकारी, स्थानीय, वैधानिक या सरकारी स्वामित्व और नियंत्रण वाली संस्था से सेवानिवृत्त|सरकारी, स्थानिक, वैधानिक किंवा सरकारी मालकी व नियंत्रणातील संस्थेतून निवृत्त|સરકારી, સ્થાનિક, વૈધાનિક અથવા સરકારી માલિકી અને નિયંત્રણવાળી સંસ્થામાંથી નિવૃત્ત",
}
QUESTIONS = {
    "farmland": "Does your farmer family own cultivable land in the land records?|क्या परिवार के नाम खेती योग्य जमीन दर्ज है?|कुटुंबाच्या नावावर लागवडयोग्य जमीन आहे का?|પરિવારના નામે ખેતીલાયક જમીન છે?",
    "kisanClear": "Have you checked that no PM-KISAN family exclusion applies, including tax, higher pensions, public office and specified professions?|क्या परिवार पर पीएम किसान की कोई अपात्रता लागू नहीं होती?|कुटुंबाला पीएम किसान अपात्रतेची अट लागू नाही हे तपासले का?|પરિવારને પીએમ કિસાનની કોઈ ગેરલાયકાત લાગુ નથી તે તપાસ્યું છે?",
    "mhResident": "Are you a Maharashtra resident?|क्या आप महाराष्ट्र की निवासी हैं?|तुम्ही महाराष्ट्राच्या रहिवासी आहात का?|શું તમે મહારાષ્ટ્રનાં રહેવાસી છો?",
    "ladkiGroup": "Married, widowed, divorced, abandoned, destitute or the one unmarried woman applying in the family?|विवाहित, विधवा, तलाकशुदा, परित्यक्ता, निराश्रित या परिवार की एक अविवाहित आवेदक?|विवाहित, विधवा, घटस्फोटित, परित्यक्ता, निराधार किंवा कुटुंबातील एक अविवाहित अर्जदार?|પરિણીત, વિધવા, છૂટાછેડા લીધેલ, ત્યક્તા, નિરાધાર કે પરિવારમાં એક અપરિણીત અરજદાર?",
    "linkedBank": "Do you have your own Aadhaar-linked bank account?|क्या आपका अपना आधार से जुड़ा बैंक खाता है?|तुमचे आधारशी जोडलेले स्वतःचे खाते आहे का?|તમારું આધાર સાથે જોડાયેલું બેંક ખાતું છે?",
    "ladkiClear": "Have you ruled out all Ladki Bahin exclusions including family tax, government employment, vehicles and overlapping benefits?|क्या आपने लाडकी बहिण योजना की सभी अपात्रता शर्तें जाँच ली हैं और कोई लागू नहीं है?|लाडकी बहीण योजनेची कोणतीही अपात्रता लागू नाही हे तपासले का?|લાડકી બહેનની કોઈ ગેરલાયકાત લાગુ નથી તે તપાસ્યું છે?",
    "solar": "Are you looking to install rooftop solar?|क्या आप छत पर सोलर लगाना चाहते हैं?|छतावर सौर यंत्रणा बसवायची आहे का?|શું તમે છત પર સોલાર લગાવવા માગો છો?",
    "grid": "Does the home have a residential grid connection?|क्या घर में घरेलू बिजली कनेक्शन है?|घरात घरगुती वीज जोडणी आहे का?|ઘરે ઘરેલુ વીજ જોડાણ છે?",
    "postMatric": "Is the student studying in India after class 10?|क्या विद्यार्थी दसवीं के बाद भारत में पढ़ रहा है?|विद्यार्थी दहावीनंतर भारतात शिकत आहे का?|વિદ્યાર્થી ધોરણ દસ પછી ભારતમાં ભણે છે?",
    "guardianIncome": "Annual parent or guardian income counted under the SC scholarship rules (₹)|छात्रवृत्ति नियमों के अनुसार माता-पिता या अभिभावक की वार्षिक आय (₹)|पालकांचे वार्षिक उत्पन्न (₹)|વાલીની વાર્ષિક આવક (₹)",
    "houseIncome": "Annual family income from all sources (₹)|कुल सालाना पारिवारिक आय (₹)|कुटुंबाचे एकूण वार्षिक उत्पन्न (₹)|કુટુંબની કુલ વાર્ષિક આવક (₹)",
    "scStudent": "Does the student have SC status?|क्या विद्यार्थी अनुसूचित जाति से है?|विद्यार्थी अनुसूचित जातीचा आहे का?|વિદ્યાર્થી અનુસૂચિત જાતિનો છે?",
    "stStudent": "Does the student have ST status?|क्या विद्यार्थी अनुसूचित जनजाति से है?|विद्यार्थी अनुसूचित जमातीचा आहे का?|વિદ્યાર્થી અનુસૂચિત જનજાતિનો છે?",
    "citizen": "Are you an Indian citizen?|क्या आप भारतीय नागरिक हैं?|तुम्ही भारतीय नागरिक आहात का?|શું તમે ભારતીય નાગરિક છો?",
    "everTax": "Are you now or have you ever been an income tax payer?|क्या आप अभी या पहले आयकरदाता रहे हैं?|तुम्ही आता किंवा पूर्वी आयकरदाता होता का?|શું તમે હાલ કે પહેલાં આવકવેરો ભરતા હતા?",
    "informal": "Do you work in the unorganised sector?|क्या आप असंगठित क्षेत्र में काम करते हैं?|तुम्ही असंघटित क्षेत्रात काम करता का?|શું તમે અસંગઠિત ક્ષેત્રમાં કામ કરો છો?",
    "insured": "Are you covered by EPFO, ESIC or NPS?|क्या आप ईपीएफओ, ईएसआईसी या एनपीएस से जुड़े हैं?|तुम्ही ईपीएफओ, ईएसआयसी किंवा एनपीएसचे सदस्य आहात का?|શું તમે ઈપીએફઓ, ઈએસઆઈસી અથવા એનપીએસમાં છો?",
    "earnings": "What is your own monthly income in rupees?|आपकी व्यक्तिगत मासिक कमाई कितने रुपये है?|तुमचे स्वतःचे मासिक उत्पन्न किती रुपये आहे?|તમારી પોતાની માસિક આવક કેટલા રૂપિયા છે?",
    "bank": "Do you have an individual bank or post office account?|क्या आपका बैंक या डाकघर में व्यक्तिगत खाता है?|बँक किंवा पोस्टात वैयक्तिक खाते आहे का?|તમારું બેંક અથવા પોસ્ટમાં વ્યક્તિગત ખાતું છે?",
    "debit": "Would you allow annual premium auto-debit? This answer gives no authorization.|सालाना प्रीमियम की स्वतः कटौती स्वीकार है? यह अनुमति नहीं है।|वार्षिक हप्ता आपोआप भरणे चालेल का? ही परवानगी नाही.|વાર્ષિક પ્રીમિયમ આપમેળે કપાય તે ચાલશે? આ મંજૂરી નથી.",
    "family": "Total people in the household|परिवार में कुल लोग|कुटुंबातील एकूण लोक|પરિવારમાં કુલ વ્યક્તિઓ",
    "children": "Children in the household|परिवार में बच्चे|कुटुंबातील मुले|પરિવારમાં બાળકો",
}
NUMERIC = ["age", "monthly", "kcc", "land", "season", "total", "house", "annual", "pension", "earnings", "guardianIncome", "houseIncome", "family", "children"]
PROFILE_FIELDS = {
    "_state": ["Current state or UT|वर्तमान राज्य|सध्याचे राज्य|વર્તમાન રાજ્ય", None],
    "_district": ["Current district|वर्तमान जिला|सध्याचा जिल्हा|વર્તમાન જિલ્લો", None],
    "_area": ["Area|क्षेत्र|परिसर|વિસ્તાર", ["Rural", "Urban"]],
    "_home": ["Hometown|गृहनगर|मूळ गाव|વતન", None],
    "_domicile": ["Legal domicile state or UT|मूल निवास राज्य|अधिवास राज्य|કાયદેસર મૂળ નિવાસ રાજ્ય", None],
    "_work": ["Work or study status|रोज़गार या पढ़ाई|काम किंवा शिक्षण|કામ અથવા અભ્યાસ", ["Student", "Salaried", "Self-employed", "Daily wage", "Farmer", "Unemployed", "Retired", "Other"]],
    "_category": ["Caste or social category|सामाजिक श्रेणी|सामाजिक प्रवर्ग|સામાજિક વર્ગ", ["SC", "ST", "OBC", "General", "Other"]],
    "_religion": ["Religion|धर्म|धर्म|ધર્મ", None],
    "_ethnicity": ["Ethnic or community identity|जातीय पहचान|समुदाय ओळख|સમુદાયની ઓળખ", None],
}
STATES = "Andaman and Nicobar Islands|Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chandigarh|Chhattisgarh|Dadra and Nagar Haveli and Daman and Diu|Delhi|Goa|Gujarat|Haryana|Himachal Pradesh|Jammu and Kashmir|Jharkhand|Karnataka|Kerala|Ladakh|Lakshadweep|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Puducherry|Punjab|Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|Uttar Pradesh|Uttarakhand|West Bengal".split("|")
BUILTIN = [
    ("Ujjwala • LPG|उज्ज्वला • गैस|उज्ज्वला • गॅस|ઉજ્જવલા • ગેસ", "https://www.pmuy.gov.in/ujjwala2.html", {}),
    ("Haryana • Old age allowance|हरियाणा • वृद्धावस्था भत्ता|हरियाणा • वृद्धापकाळ भत्ता|હરિયાણા • વૃદ્ધાવસ્થા ભથ્થું", "https://socialjusticehry.gov.in/old-age-samman-allowance-scheme/", {}),
    ("PMSBY · Accident cover|PMSBY · दुर्घटना बीमा|PMSBY · अपघात विमा|PMSBY · અકસ્માત વીમો", "https://jansuraksha.gov.in/Forms-PMSBY.aspx", {"age": [18, 70], "bank": [1, 1], "debit": [1, 1]}),
    ("PMJJBY · Life cover|PMJJBY · जीवन बीमा|PMJJBY · जीवन विमा|PMJJBY · જીવન વીમો", "https://jansuraksha.gov.in/Forms-PMJJBY.aspx", {"age": [18, 50], "bank": [1, 1], "debit": [1, 1]}),
    ("Atal Pension Yojana|अटल पेंशन योजना|अटल पेन्शन योजना|અટલ પેન્શન યોજના", "https://financialservices.gov.in/atal-pension-yojana", {"age": [18, 40], "bank": [1, 1], "citizen": [1, 1], "everTax": [0, 0]}),
    ("Jan Dhan · Basic account|जन धन खाता|जन धन खाते|જન ધન ખાતું", "https://www.pmjdy.gov.in/scheme", {"bank": [0, 0]}),
    ("PM Shram Yogi Maan-dhan|प्रधानमंत्री श्रम योगी मानधन|प्रधानमंत्री श्रम योगी मानधन|પ્રધાનમંત્રી શ્રમ યોગી માનધન", "https://www.labour.gov.in/offerings/schemes-and-services/details/pm-sym-QTOzATMtQWa", {"age": [18, 40], "informal": [1, 1], "earnings": [0, 15000], "insured": [0, 0], "tax": [0, 0], "bank": [1, 1]}),
    ("PM Surya Ghar · Rooftop solar|पीएम सूर्य घर|पीएम सूर्य घर|પીએમ સૂર્ય ઘર", "https://www.pmsuryaghar.gov.in/", {"solar": [1, 1], "grid": [1, 1]}),
    ("Post-matric scholarship · SC|मैट्रिक के बाद छात्रवृत्ति · SC|मॅट्रिकोत्तर शिष्यवृत्ती · SC|મેટ્રિક પછી શિષ્યવૃત્તિ · SC", "https://socialjustice.gov.in/index.php/schemes/25", {"postMatric": [1, 1], "scStudent": [1, 1], "guardianIncome": [0, 250000]}),
    ("Post-matric scholarship · ST|मैट्रिक के बाद छात्रवृत्ति · ST|मॅट्रिकोत्तर शिष्यवृत्ती · ST|મેટ્રિક પછી શિષ્યવૃત્તિ · ST", "https://tribal.nic.in/ScholarshiP.aspx", {"postMatric": [1, 1], "stStudent": [1, 1], "houseIncome": [0, 250000]}),
    ("PM-KISAN · Farm support|पीएम किसान|पीएम किसान|પીએમ કિસાન", "https://pmkisan.gov.in/", {"farmland": [1, 1], "kisanClear": [1, 1], "tax": [0, 0]}),
    ("Maharashtra · Majhi Ladki Bahin|महाराष्ट्र · माझी लाडकी बहीण|महाराष्ट्र · माझी लाडकी बहीण|મહારાષ્ટ્ર · લાડકી બહેન", "https://ladakibahin.maharashtra.gov.in/", {"woman": [1, 1], "age": [21, 65], "mhResident": [1, 1], "houseIncome": [0, 250000], "ladkiGroup": [1, 1], "linkedBank": [1, 1], "ladkiClear": [1, 1], "tax": [0, 0], "linkedBank": [1, 1]}),
]
NUMERIC_RE = re.compile(r"^\d{1,11}(\.\d{1,2})?$")


def translate(text, lang):
    parts = text.split("|")
    return parts[lang] if lang < len(parts) and parts[lang] else parts[0]


def question_text(key, lang):
    text = QUESTIONS.get(key) or LABELS.get(key)
    return translate(text, lang) if text else ""


def profile_value(key, value):
    if key == "_discovery":
        return value == "1"
    if key not in PROFILE_FIELDS or not isinstance(value, str):
        return False
    options = PROFILE_FIELDS[key][1]
    if key in ("_state", "_domicile"):
        return value in STATES
    return value in options if options else bool(re.fullmatch(r"[\w\u0900-\u0dff][\w\u0900-\u0dff .’'-]{0,53}", value, re.UNICODE))


def valid(key, value):
    if not isinstance(value, str):
        return False
    if key in QUESTIONS or key in LABELS:
        if not NUMERIC_RE.fullmatch(value):
            return False
        if key not in ("age", "family", "children"):
            return True
        number = float(value)
        return number.is_integer() and number <= 125 and (key != "family" or number > 0)
    return profile_value(key, value)


def residence(f):
    if any(f.get(k) and f.get(k) != "Haryana" for k in ("_state", "_domicile")):
        return "0"
    if f.get("_state") == "Haryana" and f.get("_domicile") == "Haryana":
        return "1"
    return f.get("resident")


def resolved(f):
    nxt = dict(f)
    state = residence(f)
    if state:
        nxt["resident"] = state
    if f.get("_work") == "Student" and f.get("_category") and f.get("_category") != "Other":
        nxt["scStudent"] = "1" if f.get("_category") == "SC" else "0"
        nxt["stStudent"] = "1" if f.get("_category") == "ST" else "0"
    return nxt


def assess(f, scheme_id, version=2):
    rows = []

    def add(key, rule, ok, ref=""):
        x = f.get(key)
        if rule in ("?", "Y", "N"):
            okval = x in ("0", "1")
        else:
            okval = isinstance(x, str) and bool(NUMERIC_RE.fullmatch(x)) and float(x) < 1e12 and (key != "age" or (float(x) <= 125 and float(x).is_integer()))
        rows.append({"key": key, "rule": rule, "pass": (ok(okval and float(x)) if okval else None), "ref": ref})

    review = False
    amount = 0
    if scheme_id == 0:
        add("age", "≥ 18", lambda x: x >= 18)
        add("woman", "Y", lambda x: bool(x))
        for key, n in (("lpg", 13), ("professional", 2), ("tax", 3), ("employee", 4), ("company", 5), ("vehicle", 11), ("equipment", 12)):
            add(key, "N", lambda x: not x, "§" + str(n))
        add("monthly", "≤ 10000", lambda x: x <= 10000, "§1")
        add("kcc", "≤ 50000", lambda x: x <= 50000, "§6")
        add("land", "≤ 2.5", lambda x: x <= 2.5, "§7")
        add("season", "< 5", lambda x: x < 5, "§8")
        add("total", "< 7.5", lambda x: x < 7.5, "§9")
        add("house", "≤ 30", lambda x: x <= 30, "§10")
    else:
        add("age", "≥ 60", lambda x: x >= 60)
        add("resident", "Y", lambda x: bool(x))
        cap = 300000 if version else 200000
        add("annual", "≤ " + str(cap), lambda x: x <= cap, "05.04.23")
        add("pension", "≥ 0", lambda x: x >= 0)
        if float(f.get("pension") or 0) > 0:
            review = True
            if version == 2 and float(f["pension"]) < 3200:
                add("retiree", "?", lambda x: True, "08.07.24")
                if f.get("retiree") == "1":
                    review = False
                    amount = round(3200 - float(f["pension"]), 2)
    missing = [r for r in rows if r["pass"] is None]
    status = "excluded" if any(r["pass"] is False for r in rows) else ("missing" if missing else ("review" if review else "possible"))
    return {"rows": rows, "status": status, "missing": missing, "amount": amount if status == "possible" else 0}


def scheme_rows(extras=None):
    rows = []
    for i, (title, url, rules) in enumerate(BUILTIN):
        rows.append({"title": title, "url": url, "rules": rules, "rev": 1, "i": i})
    for x in extras or []:
        rows.append({**x, "i": len(rows)})
    return rows


def screen(f, extras=None):
    out = []
    for row in scheme_rows(extras):
        if row["i"] < 2:
            status = assess(f, row["i"])["status"]
        else:
            tests = []
            for k, bounds in row["rules"].items():
                if not valid(k, f.get(k)):
                    tests.append(None)
                else:
                    tests.append(bounds[0] <= float(f[k]) <= bounds[1])
            status = "excluded" if False in tests else ("missing" if None in tests else "possible")
        out.append({"title": row["title"], "url": row["url"], "status": status, "rev": row.get("rev", 1), "rules": row.get("rules", {})})
    return out


def assessment(f, extras=None):
    f = resolved(f)
    targets = f.get("_focus").split("|") if isinstance(f.get("_focus"), str) and f.get("_focus") else None
    rows = [dict(r, i=i) for i, r in enumerate(screen(f, extras))]
    selected = []
    for row in rows:
        if targets:
            keep = row["url"] in targets
        elif row["i"] == 10:
            keep = f.get("_work") == "Farmer" or f.get("farmland") == "1"
        elif row["i"] == 11:
            keep = f.get("mhResident") == "1" or f.get("_state") == "Maharashtra" or f.get("_domicile") == "Maharashtra"
        elif row["i"] == 7:
            keep = f.get("solar") == "1"
        elif row["i"] in (8, 9):
            keep = f.get("postMatric") == "1" or f.get("_work") == "Student"
        else:
            keep = True
        if keep:
            selected.append(row)
    needed = set()
    for row in selected:
        if row["status"] != "missing":
            continue
        if row["i"] < 2:
            needed.update(m["key"] for m in assess(f, row["i"])["missing"])
        else:
            needed.update(k for k in row["rules"] if not valid(k, f.get(k)))
    complete = bool(selected) and (not needed or f.get("_discovery") == "1")
    return {
        "suggestions": [r for r in selected if r["status"] in ("missing", "review")] if complete else [],
        "needed": sorted(needed),
        "complete": complete,
        "matches": [r for r in selected if r["status"] == "possible"] if complete else [],
        "manual": complete and any(r["status"] == "review" for r in selected),
    }


def valid_focus(value, extras=None):
    if not isinstance(value, str) or not value or len(value) > 3000:
        return False
    allowed = {r["url"] for r in screen({}, extras)}
    targets = value.split("|")
    return len(targets) <= 12 and all(u in allowed for u in targets)


def monitoring(f, extras=None):
    if f.get("_discovery") != "1" or not f.get("_focus"):
        return assessment(f, extras)
    broad = dict(f)
    broad.pop("_focus", None)
    wide = assessment(broad, extras)
    focused = assessment(f, extras)
    merged = {r["url"]: r for r in [*wide["matches"], *focused["matches"]]}
    return {**wide, "matches": list(merged.values())}


def reviewed_rows(conn):
    out = []
    for r in conn.execute("SELECT url,title,rules,rev FROM candidates WHERE rules IS NOT NULL"):
        try:
            rules = json.loads(r["rules"])
        except ValueError:
            continue
        out.append({"url": r["url"], "title": r["title"], "rules": rules, "rev": r["rev"]})
    return out


# ---------- fallbacks ----------

OFFLINE_HELP = {
    0: "I can help screen government schemes, read pages aloud, and keep your checklist private. Type or speak what you need.",
    1: "मैं सरकारी योजनाओं की जाँच, पृष्ठ पढ़ने और आपकी सूची सुरक्षित रखने में मदद कर सकता हूँ। जो चाहिए, लिखें या बोलें।",
    2: "मी सरकारी योजनांची तपासणी, पाने वाचणे आणि तुमची यादी खाजगी ठेवण्यात मदत करू शकतो. हवे ते लिहा किंवा बोला.",
    3: "હું સરકારી યોજનાઓની તપાસ, પાનાં વાંચવા અને તમારી યાદી ખાનગી રાખવામાં મદદ કરી શકું છું. જોઈતું હોય તે લખો કે બોલો.",
}
OFFLINE_NEXT = {
    "situation": 0,
    "age": 0,
    "woman": 0,
    "resident": 0,
    "lpg": 0,
    "monthly": 0,
    "pension": 0,
    "kcc": 0,
    "annual": 0,
    "farmland": 0,
    "_state": 0,
}


def offline_extract(b):
    lang = int(b.get("lang", 0)) % 4
    message = str(b.get("message") or "").strip()[:300]
    facts = {}
    field = b.get("field")
    context = b.get("context") if isinstance(b.get("context"), dict) else {}
    known = dict(context) if context else {}
    known.update(b.get("known") if isinstance(b.get("known"), dict) else {})
    lower = message.lower()
    digits = re.findall(r"\d[\d,]*", message.replace(",", ""))
    yes = bool(re.search(r"\b(yes|haan|ha|ji)\b|हाँ|हां|हो|હા", lower))
    no = bool(re.search(r"\b(no|nahi|nahin|na)\b|नहीं|नाही|ના", lower))
    if field in NUMERIC and digits:
        facts[field] = str(int(float(digits[0])))
    elif field in QUESTIONS and (yes or no):
        facts[field] = "1" if yes else "0"
    elif field in ("woman", "resident") and (yes or no):
        facts[field] = "1" if yes else "0"
    if "woman" in lower or "महिला" in message:
        facts.setdefault("woman", "1")
    if digits and re.search(r"(year|saal|साल|वर्ष|વર્ષ)", lower) and "age" not in facts:
        facts["age"] = str(int(float(digits[0])))
    merged = dict(known)
    merged.update(facts)
    needed = assessment(merged)["needed"] if merged else []
    next_field = needed[0] if needed else "_state"
    if field == "situation" and not facts:
        next_field = "age" if "age" not in merged else (needed[0] if needed else "_state")
    question = question_text(next_field, lang) or translate(
        "Tell me more about your household income and who needs support.|अपने परिवार की आय और किसे मदद चाहिए, बताइए।|तुमच्या कुटुंबाचे उत्पन्न आणि कोणाला मदत हवी आहे सांगा.|તમારા પરિવારની આવક અને કોને મદદ જોઈએ તે જણાવો.",
        lang,
    )
    return {
        "facts": facts,
        "needs": [message] if message else [],
        "scope": "general",
        "targets": [],
        "uncovered": [],
        "question": question,
        "questionText": question,
        "nextTopic": next_field,
        "search": [],
        "searchTerms": [],
        "offline": True,
    }


def offline_help(b):
    lang = int(b.get("lang", 0)) % 4
    return {
        "say": OFFLINE_HELP[lang],
        "next": [],
        "actions": [],
        "offline": True,
    }


def offline_speech(lang):
    return {"transcript": "", "lang": LANGS[lang % 4], "fallback": "browser", "offline": True}


# ---------- routes ----------


def read_body(request: Request):
    raw = getattr(request.state, "raw_body", None)
    if raw is None:
        raw = getattr(request, "_body", b"") or b""
    try:
        data = json.loads(raw or b"{}")
    except Exception:
        return {}
    return data if isinstance(data, dict) else {}


def current_account(conn, request):
    auth = request.headers.get("authorization") or ""
    if not auth.startswith("Bearer "):
        return None
    token = digest(auth[7:])
    row = conn.execute("SELECT * FROM sessions WHERE token=?", (token,)).fetchone()
    if not row or row["expires"] <= now_ms():
        return None
    acc = conn.execute("SELECT * FROM accounts WHERE id=?", (row["account"],)).fetchone()
    if not acc:
        return None
    conn.execute("UPDATE sessions SET expires=? WHERE token=?", (now_ms() + SESSION_DAYS * SCHEME_DAY, token))
    return acc


def make_session(conn, account_id):
    token = secrets.token_urlsafe(32)
    t = now_ms()
    conn.execute("INSERT INTO sessions VALUES(?,?,?,?)", (digest(token), account_id, t + SESSION_DAYS * SCHEME_DAY, t))
    return token


def account_payload(conn, acc, token=None):
    vault = {}
    if acc["vault"]:
        try:
            vault = unseal(acc["vault"], acc["id"])
        except Exception:
            vault = {}
    out = {
        "id": acc["id"],
        "alias": acc["alias"],
        "email": acc["email"],
        "facts": vault.get("facts", {}),
        "focus": vault.get("focus", ""),
        "links": [],
    }
    if token:
        out["token"] = token
    return out


@router.get("/api/health")
def parity_health():
    try:
        migrate()
    except Exception:
        return err(500, "Database unavailable")
    return {"status": "ok", "backend": "python"}


@router.post("/api/register")
def parity_register(request: Request):
    migrate()
    b = read_body(request)
    alias = b.get("alias")
    proof = b.get("proof")
    email = b.get("email")
    if not (isinstance(alias, str) and re.fullmatch(r"[a-z0-9][a-z0-9_.-]{2,31}", alias)):
        return err(422, "Choose a username of 3-32 lowercase letters or digits")
    if not (isinstance(proof, str) and len(proof) >= 16):
        return err(422, "Password proof required")
    if email is not None and not (isinstance(email, str) and re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email)):
        return err(422, "Invalid email")
    with connect() as conn:
        acc_id = sign("alias:" + alias)
        verifier = sign("password:" + acc_id + ":" + proof)
        if conn.execute("SELECT id FROM accounts WHERE id=?", (acc_id,)).fetchone():
            return err(409, "Username already taken")
        t = now_ms()
        conn.execute(
            "INSERT INTO accounts(id,alias,verifier,email,vault,created) VALUES(?,?,?,?,?,?)",
            (acc_id, alias, verifier, email, seal({"facts": {}, "focus": ""}, acc_id), t),
        )
        token = make_session(conn, acc_id)
        acc = conn.execute("SELECT * FROM accounts WHERE id=?", (acc_id,)).fetchone()
        return account_payload(conn, acc, token)


@router.post("/api/login")
def parity_login(request: Request):
    migrate()
    b = read_body(request)
    alias, proof = b.get("alias"), b.get("proof")
    if not isinstance(alias, str) or not isinstance(proof, str):
        return err(422, "Username and password required")
    with connect() as conn:
        acc = conn.execute("SELECT * FROM accounts WHERE alias=?", (alias.lower(),)).fetchone()
        if not acc or not hmac.compare_digest(acc["verifier"], sign("password:" + acc["id"] + ":" + proof)):
            return err(401, "Invalid username or password")
        token = make_session(conn, acc["id"])
        return account_payload(conn, acc, token)


@router.post("/api/resume")
def parity_resume(request: Request):
    migrate()
    with connect() as conn:
        acc = current_account(conn, request)
        if not acc:
            return err(401, "Session expired")
        return account_payload(conn, acc)


@router.post("/api/logout")
def parity_logout(request: Request):
    auth = request.headers.get("authorization") or ""
    if auth.startswith("Bearer "):
        with connect() as conn:
            conn.execute("DELETE FROM sessions WHERE token=?", (digest(auth[7:]),))
    return {"ok": True}


@router.post("/api/delete")
def parity_delete(request: Request):
    migrate()
    b = read_body(request)
    with connect() as conn:
        acc = current_account(conn, request)
        if not acc:
            return err(401, "Session expired")
        if b.get("confirm") != acc["alias"]:
            return err(422, "Type your username to confirm deletion")
        conn.execute("DELETE FROM sessions WHERE account=?", (acc["id"],))
        conn.execute("DELETE FROM links WHERE owner=?", (acc["id"],))
        conn.execute("DELETE FROM accounts WHERE id=?", (acc["id"],))
        return {"ok": True}


def clean_facts(raw, focus=""):
    facts = {}
    if not isinstance(raw, dict):
        return None
    if len(raw) > 80:
        return None
    for k, v in raw.items():
        if not isinstance(k, str) or len(k) > 40:
            continue
        if k == "facts" or not (isinstance(v, str) or isinstance(v, (int, float))):
            continue
        sv = str(v)
        if valid(k, sv):
            facts[k] = sv
    if focus:
        if not valid_focus(focus):
            return None
        facts["_focus"] = focus
    return facts


@router.post("/api/save")
def parity_save(request: Request):
    migrate()
    b = read_body(request)
    with connect() as conn:
        acc = current_account(conn, request)
        if not acc:
            return err(401, "Sign in to save your screening")
        clean = clean_facts(b.get("facts", {}), b.get("focus", "") or "")
        if clean is None:
            return err(422, "Invalid profile data")
        extras = reviewed_rows(conn)
        result = monitoring(clean, extras)
        if b.get("diff") is True:
            prev = {}
            try:
                prev = unseal(acc["vault"], acc["id"]).get("facts", {})
            except Exception:
                prev = {}
            result["previous"] = prev
        conn.execute(
            "UPDATE accounts SET vault=?,checked=?,due=? WHERE id=?",
            (seal({"facts": clean, "focus": clean.get("_focus", "")}, acc["id"]), now_ms(), now_ms() + 30 * SCHEME_DAY, acc["id"]),
        )
        return {"ok": True, **result}


@router.post("/api/updates")
def parity_updates(request: Request):
    migrate()
    with connect() as conn:
        acc = current_account(conn, request)
        if not acc:
            return err(401, "Sign in required")
        return {"updates": [], "checked": acc["checked"]}


@router.post("/api/seen")
def parity_seen(request: Request):
    migrate()
    with connect() as conn:
        acc = current_account(conn, request)
        if not acc:
            return err(401, "Sign in required")
        conn.execute("UPDATE accounts SET pending=0 WHERE id=?", (acc["id"],))
        return {"ok": True}


@router.post("/api/rescan")
def parity_rescan(request: Request):
    return parity_save(request)


def link_payload(r):
    return {"id": r["id"], "email": r["email"], "accepted": bool(r["accepted"]), "created": r["created"]}


@router.post("/api/family/invite")
def parity_family_invite(request: Request):
    migrate()
    b = read_body(request)
    email = b.get("email")
    if not (isinstance(email, str) and re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email)):
        return err(422, "Enter a valid email address")
    with connect() as conn:
        acc = current_account(conn, request)
        if not acc:
            return err(401, "Sign in required")
        if len(conn.execute("SELECT id FROM links WHERE owner=?", (acc["id"],)).fetchall()) >= 8:
            return err(429, "Family link limit reached")
        token = secrets.token_urlsafe(24)
        link_id = secrets.token_hex(12)
        conn.execute(
            "INSERT INTO links VALUES(?,?,?,?,?,?)",
            (link_id, acc["id"], email.lower(), digest(token), 0, now_ms()),
        )
        row = conn.execute("SELECT * FROM links WHERE id=?", (link_id,)).fetchone()
        return {"link": link_payload(row), "code": token}


@router.post("/api/family/accept")
def parity_family_accept(request: Request):
    migrate()
    b = read_body(request)
    code = b.get("code")
    if not isinstance(code, str) or len(code) < 16:
        return err(422, "Invite code required")
    with connect() as conn:
        acc = current_account(conn, request)
        if not acc:
            return err(401, "Sign in required")
        row = conn.execute("SELECT * FROM links WHERE token=?", (digest(code),)).fetchone()
        if not row or row["accepted"]:
            return err(404, "Invite not found or already used")
        if row["owner"] == acc["id"]:
            return err(422, "Cannot accept your own invite")
        if row["email"] != (acc["email"] or "").lower():
            return err(403, "Sign in with the invited email address to accept")
        conn.execute("UPDATE links SET accepted=1 WHERE id=?", (row["id"],))
        return {"ok": True, "link": link_payload(conn.execute("SELECT * FROM links WHERE id=?", (row["id"],)).fetchone())}


@router.post("/api/family/remove")
def parity_family_remove(request: Request):
    migrate()
    b = read_body(request)
    with connect() as conn:
        acc = current_account(conn, request)
        if not acc:
            return err(401, "Sign in required")
        link_id = b.get("id")
        row = conn.execute("SELECT * FROM links WHERE id=?", (link_id,)).fetchone()
        if not row or (row["owner"] != acc["id"] and row["email"] != (acc["email"] or "").lower()):
            return err(404, "Family link not found")
        conn.execute("DELETE FROM links WHERE id=?", (link_id,))
        return {"ok": True}


@router.post("/api/email/status")
def parity_email_status(request: Request):
    return {"enabled": bool(os.getenv("RESEND_API_KEY") and os.getenv("EMAIL_FROM")), "fallback": "username"}


@router.post("/api/email/start")
def parity_email_start(request: Request):
    migrate()
    b = read_body(request)
    email = b.get("email")
    if not os.getenv("RESEND_API_KEY") or not os.getenv("EMAIL_FROM"):
        return JSONResponse({"error": "Email sign-in unavailable; use username sign-in", "fallback": "username"}, status_code=503)
    if not (isinstance(email, str) and re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email)):
        return err(422, "Enter a valid email address")
    with connect() as conn:
        code = f"{secrets.randbelow(1000000):06d}"
        conn.execute(
            "INSERT OR REPLACE INTO challenges VALUES(?,?,?,?)",
            (email.lower(), digest(code), now_ms() + 10 * 60000, 0),
        )
        try:
            httpx.post(
                "https://api.resend.com/emails",
                headers={"Authorization": "Bearer " + os.environ["RESEND_API_KEY"]},
                json={"from": os.environ["EMAIL_FROM"], "to": [email], "subject": "Your HaqEngine code", "text": f"Your code is {code}"},
                timeout=10,
            ).raise_for_status()
        except Exception:
            return JSONResponse({"error": "Email delivery unavailable; use username sign-in", "fallback": "username"}, status_code=503)
    return {"sent": True}


@router.post("/api/email/verify")
def parity_email_verify(request: Request):
    migrate()
    b = read_body(request)
    email, code = b.get("email"), b.get("code")
    if not (isinstance(email, str) and isinstance(code, str)):
        return err(422, "Email and code required")
    with connect() as conn:
        row = conn.execute("SELECT * FROM challenges WHERE email=?", (email.lower(),)).fetchone()
        if not row or row["expires"] <= now_ms() or row["attempts"] >= 5:
            return err(401, "Code expired; request a new one")
        if not hmac.compare_digest(row["code"], digest(code)):
            conn.execute("UPDATE challenges SET attempts=attempts+1 WHERE email=?", (email.lower(),))
            return err(401, "Incorrect code")
        conn.execute("DELETE FROM challenges WHERE email=?", (email.lower(),))
        acc = conn.execute("SELECT * FROM accounts WHERE email=?", (email.lower(),)).fetchone()
        if not acc:
            alias = "u" + secrets.token_hex(4)
            acc_id = sign("alias:" + alias)
            conn.execute(
                "INSERT INTO accounts(id,alias,verifier,email,vault,created) VALUES(?,?,?,?,?,?)",
                (acc_id, alias, sign("email:" + acc_id), email.lower(), seal({"facts": {}, "focus": ""}, acc_id), now_ms()),
            )
            acc = conn.execute("SELECT * FROM accounts WHERE id=?", (acc_id,)).fetchone()
        token = make_session(conn, acc["id"])
        return account_payload(conn, acc, token)


@router.post("/api/speech")
def parity_speech(request: Request):
    migrate()
    b = read_body(request)
    lang = int(b.get("lang", 0)) % 4
    audio = b.get("audio")
    if not isinstance(audio, str) or not audio:
        return err(422, "Audio required")
    key = os.getenv("SARVAM_API_KEY")
    if not key:
        return offline_speech(lang)
    content = audio.split(",", 1)[-1]
    try:
        raw = base64.b64decode(content)
        mime = "audio/wav"
        res = httpx.post(
            "https://api.sarvam.ai/speech-to-text",
            headers={"api-subscription-key": key},
            files={"file": ("reply.wav", raw, mime)},
            data={"model": "saarika:v2.5", "language_code": LANGS[lang]},
            timeout=25,
        )
        res.raise_for_status()
        transcript = str(res.json().get("transcript") or "").strip()[:500]
        if not transcript:
            return offline_speech(lang)
        return {"transcript": transcript, "lang": LANGS[lang]}
    except Exception:
        return offline_speech(lang)


@router.post("/api/guest-speech")
def parity_guest_speech(request: Request):
    return parity_speech(request)


@router.post("/api/assistant")
def parity_assistant(request: Request):
    return parity_guest_assistant(request)


@router.post("/api/guest-assistant")
def parity_guest_assistant(request: Request):
    migrate()
    b = read_body(request)
    lang = int(b.get("lang", 0)) % 4
    message = b.get("message")
    if not isinstance(message, str) or not message.strip() or len(message) > 500:
        return err(422, "Message required")
    key = os.getenv("GEMINI_API_KEY")
    fallback = offline_extract(b)
    if not key:
        return fallback
    with connect() as conn:
        extras = reviewed_rows(conn)
    prompt = {
        "message": message.strip(),
        "lang": LANGS[lang],
        "field": b.get("field", "situation"),
        "known": b.get("known") if isinstance(b.get("known"), dict) else {},
        "context": b.get("context") if isinstance(b.get("context"), dict) else {},
        "schemes": [{"url": r["url"], "title": translate(r["title"], lang), "rules": r["rules"]} for r in scheme_rows(extras)],
        "instructions": "Extract facts as string keys from the catalog. Reply JSON with facts, needs, scope, targets, uncovered, question, nextTopic, searchTerms.",
    }
    models = [os.getenv("GEMINI_MODEL", "gemini-2.5-flash"), "gemini-2.5-flash-lite"]
    for model in models:
        try:
            res = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}",
                json={
                    "contents": [{"role": "user", "parts": [{"text": json.dumps(prompt)}]}],
                    "generationConfig": {"responseMimeType": "application/json"},
                },
                timeout=25,
            )
            res.raise_for_status()
            text = res.json()["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(text)
            if not isinstance(parsed, dict):
                raise ValueError()
            result = {**fallback, **parsed, "offline": False}
            if not result.get("question"):
                result["question"] = fallback["question"]
            result["questionText"] = result.get("questionText") or result["question"]
            return result
        except Exception:
            continue
    return fallback


@router.post("/api/help")
def parity_help(request: Request):
    return parity_guest_help(request)


@router.post("/api/guest-help")
def parity_guest_help(request: Request):
    migrate()
    b = read_body(request)
    message = b.get("message")
    if not isinstance(message, str) or not message.strip() or len(message) > 500:
        return err(422, "Message required")
    key = os.getenv("GEMINI_API_KEY")
    fallback = offline_help(b)
    if not key:
        return fallback
    for model in [os.getenv("GEMINI_MODEL", "gemini-2.5-flash"), "gemini-2.5-flash-lite"]:
        try:
            res = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}",
                json={
                    "contents": [{"role": "user", "parts": [{"text": json.dumps({"message": message, "lang": LANGS[int(b.get("lang", 0)) % 4], "instructions": "Answer briefly and return JSON {say,next,actions}."})}]}],
                    "generationConfig": {"responseMimeType": "application/json"},
                },
                timeout=25,
            )
            res.raise_for_status()
            parsed = json.loads(res.json()["candidates"][0]["content"]["parts"][0]["text"])
            if isinstance(parsed, dict) and parsed.get("say"):
                return {**fallback, **parsed, "offline": False}
        except Exception:
            continue
    return fallback


@router.post("/api/read")
def parity_read(request: Request):
    migrate()
    b = read_body(request)
    lang = int(b.get("lang", 0)) % 4
    key = os.getenv("SARVAM_API_KEY")
    if not key:
        return {"audio": None, "fallback": "device", "offline": True}
    return {"audio": None, "fallback": "device", "offline": True}


@router.get("/api/audio")
def parity_audio(lang: int = 0, field: str = ""):
    return JSONResponse({"error": "Audio unavailable; device voice fallback", "fallback": "device"}, status_code=503)


@router.post("/api/coverage")
def parity_coverage(request: Request):
    migrate()
    with connect() as conn:
        rows = []
        for r in conn.execute("SELECT url,owner,changed,checked,failed FROM watch ORDER BY changed DESC,checked DESC"):
            rows.append({"url": r["url"], "owner": r["owner"], "status": "ok" if not r["failed"] else "failed", "checked": r["checked"], "changed": r["changed"], "failed": r["failed"]})
        count = conn.execute("SELECT count(*) FROM candidates WHERE rules IS NULL").fetchone()[0]
        return {"sources": rows, "count": count}


@router.post("/api/verify-scheme")
def parity_verify_scheme(request: Request):
    b = read_body(request)
    url = b.get("url")
    if not isinstance(url, str) or not url.startswith("https://"):
        return err(422, "Official https URL required")
    allowed = {r["url"] for r in scheme_rows()}
    return {"verified": url in allowed, "url": url}


@router.post("/api/client-error")
def parity_client_error(request: Request):
    migrate()
    b = read_body(request)
    if not isinstance(b.get("message"), str) or not b["message"].strip():
        return err(400, "Missing error report")
    with connect() as conn:
        conn.execute("INSERT INTO receipts VALUES(?,?,?,?)", (secrets.token_hex(8), "client", "client-error", now_ms()))
    return {"ok": True}


@router.post("/api/push")
def parity_push(request: Request):
    migrate()
    b = read_body(request)
    with connect() as conn:
        acc = current_account(conn, request)
        if not acc:
            return err(401, "Sign in required")
        sub = b.get("subscription")
        if acc and not sub:
            conn.execute("UPDATE accounts SET subscription=NULL,endpoint=NULL,pending=0 WHERE id=?", (acc["id"],))
            return {"ok": True}
        if not isinstance(sub, dict) or not sub.get("endpoint"):
            return err(422, "Push subscription required")
        conn.execute("UPDATE accounts SET subscription=?,endpoint=? WHERE id=?", (json.dumps(sub), sub["endpoint"], acc["id"]))
        return {"ok": True, "vapidPublicKey": os.getenv("VAPID_PUBLIC_KEY")}


@router.post("/api/test-push")
def parity_test_push(request: Request):
    migrate()
    with connect() as conn:
        acc = current_account(conn, request)
        if not acc:
            return err(401, "Sign in required")
    return {"ok": True, "sent": False, "fallback": "skipped"}


@router.post("/api/staff/summary")
def parity_staff_summary(request: Request):
    migrate()
    token = os.getenv("ADMIN_TOKEN", "")
    auth = request.headers.get("authorization") or ""
    if len(token) < 24 or not hmac.compare_digest(digest(auth), digest("Bearer " + token)):
        return err(403, "Access denied")
    with connect() as conn:
        return {"accounts": conn.execute("SELECT count(*) FROM accounts").fetchone()[0], "sources": conn.execute("SELECT count(*) FROM watch").fetchone()[0]}


@router.post("/api/staff/compare")
def parity_staff_compare(request: Request):
    migrate()
    token = os.getenv("ADMIN_TOKEN", "")
    auth = request.headers.get("authorization") or ""
    if len(token) < 24 or not hmac.compare_digest(digest(auth), digest("Bearer " + token)):
        return err(403, "Access denied")
    b = read_body(request)
    with connect() as conn:
        row = conn.execute("SELECT * FROM watch WHERE url=?", (b.get("url"),)).fetchone()
        if not row or not row["changed"]:
            return err(404, "No changed source to compare")
        return {"before": "", "after": row["hash"]}


def include_parity(app):
    @app.middleware("http")
    async def parity_capture(request: Request, call_next):
        if request.method == "POST":
            request.state.raw_body = await request.body()
        return await call_next(request)

    app.include_router(router)
