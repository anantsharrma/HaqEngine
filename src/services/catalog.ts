import { residence } from "./profile.ts";
import { assess, labels, portals, schemes, type Facts } from "../rules.ts";
export const jaipurUrl =
  "https://transport.rajasthan.gov.in/content/transportportal/en/jaipur-bus/offce-orders/traffic-orders.html";
export const questions = {
  busRegular:
    "Are you a regular school, college or university student in Jaipur? Coaching alone and distance learning do not count.|क्या आप जयपुर में स्कूल, कॉलेज या विश्वविद्यालय के नियमित विद्यार्थी हैं? सिर्फ कोचिंग या दूरस्थ पढ़ाई मान्य नहीं है।|तुम्ही जयपूरमध्ये शाळा, महाविद्यालय किंवा विद्यापीठात नियमित विद्यार्थी आहात का? फक्त शिकवणी किंवा दूरस्थ शिक्षण मान्य नाही.|શું તમે જયપુરની શાળા, કૉલેજ કે યુનિવર્સિટીના નિયમિત વિદ્યાર્થી છો? માત્ર કોચિંગ કે દૂરસ્થ અભ્યાસ માન્ય નથી.",
  busRoute:
    "Is this trip between your Jaipur home and your school or college?|क्या यह सफ़र जयपुर में घर और शिक्षण संस्थान के बीच है?|हा प्रवास जयपूरमधील घर आणि शिक्षणसंस्था यांदरम्यान आहे का?|શું આ મુસાફરી જયપુરમાં ઘર અને શિક્ષણ સંસ્થા વચ્ચે છે?",
  busDistance:
    "One-way distance from home to your institution in km?|घर से शिक्षण संस्थान की एक तरफ़ की दूरी कितने किमी है?|घरापासून शिक्षणसंस्थेपर्यंतचे एकेरी अंतर किती किमी आहे?|ઘરથી શિક્ષણ સંસ્થા સુધીનું એક તરફનું અંતર કેટલા કિમી છે?",
  busService:
    "Do you take an ordinary non-AC JCTSL city bus?|क्या आप JCTSL की साधारण नॉन-एसी सिटी बस लेते हैं?|तुम्ही JCTSL च्या साध्या नॉन-एसी बसने जाता का?|શું તમે JCTSLની સામાન્ય નોન-એસી સિટી બસમાં જાઓ છો?",
  busDay:
    "Is it a teaching day with no government or declared education holiday?|क्या उस दिन पढ़ाई है और कोई सरकारी या घोषित शैक्षणिक छुट्टी नहीं है?|त्या दिवशी वर्ग आहेत आणि शासकीय किंवा जाहीर शैक्षणिक सुट्टी नाही ना?|શું તે દિવસે વર્ગ છે અને સરકારી કે જાહેર કરેલી શૈક્ષણિક રજા નથી?",
  ...labels,
  farmland:
    "Does your farmer family own cultivable land in the land records?|क्या परिवार के नाम खेती योग्य जमीन दर्ज है?|कुटुंबाच्या नावावर लागवडयोग्य जमीन आहे का?|પરિવારના નામે ખેતીલાયક જમીન છે?",
  kisanClear:
    "Have you checked that no PM-KISAN family exclusion applies, including tax, higher pensions, public office and specified professions?|क्या परिवार पर पीएम किसान की कोई अपात्रता लागू नहीं होती?|कुटुंबाला पीएम किसान अपात्रतेची अट लागू नाही हे तपासले का?|પરિવારને પીએમ કિસાનની કોઈ ગેરલાયકાત લાગુ નથી તે તપાસ્યું છે?",
  mhResident:
    "Are you a Maharashtra resident?|क्या आप महाराष्ट्र की निवासी हैं?|तुम्ही महाराष्ट्राच्या रहिवासी आहात का?|શું તમે મહારાષ્ટ્રનાં રહેવાસી છો?",
  ladkiGroup:
    "Married, widowed, divorced, abandoned, destitute or the one unmarried woman applying in the family?|विवाहित, विधवा, तलाकशुदा, परित्यक्ता, निराश्रित या परिवार की एक अविवाहित आवेदक?|विवाहित, विधवा, घटस्फोटित, परित्यक्ता, निराधार किंवा कुटुंबातील एक अविवाहित अर्जदार?|પરિણીત, વિધવા, છૂટાછેડા લીધેલ, ત્યક્તા, નિરાધાર કે પરિવારમાં એક અપરિણીત અરજદાર?",
  linkedBank:
    "Do you have your own Aadhaar-linked bank account?|क्या आपका अपना आधार से जुड़ा बैंक खाता है?|तुमचे आधारशी जोडलेले स्वतःचे खाते आहे का?|તમારું આધાર સાથે જોડાયેલું બેંક ખાતું છે?",
  ladkiClear:
    "Have you ruled out all Ladki Bahin exclusions including family tax, government employment, vehicles and overlapping benefits?|क्या आपने लाडकी बहिण योजना की सभी अपात्रता शर्तें जाँच ली हैं और कोई लागू नहीं है?|लाडकी बहीण योजनेची कोणतीही अपात्रता लागू नाही हे तपासले का?|લાડકી બહેનની કોઈ ગેરલાયકાત લાગુ નથી તે તપાસ્યું છે?",

  solar:
    "Are you looking to install rooftop solar?|क्या आप छत पर सोलर लगाना चाहते हैं?|छतावर सौर यंत्रणा बसवायची आहे का?|શું તમે છત પર સોલાર લગાવવા માગો છો?",
  grid: "Does the home have a residential grid connection?|क्या घर में घरेलू बिजली कनेक्शन है?|घरात घरगुती वीज जोडणी आहे का?|ઘરે ઘરેલુ વીજ જોડાણ છે?",
  postMatric:
    "Is the student studying in India after class 10?|क्या विद्यार्थी दसवीं के बाद भारत में पढ़ रहा है?|विद्यार्थी दहावीनंतर भारतात शिकत आहे का?|વિદ્યાર્થી ધોરણ દસ પછી ભારતમાં ભણે છે?",
  guardianIncome:
    "Annual parent or guardian income counted under the SC scholarship rules (₹)|छात्रवृत्ति नियमों के अनुसार माता-पिता या अभिभावक की वार्षिक आय (₹)|पालकांचे वार्षिक उत्पन्न (₹)|વાલીની વાર્ષિક આવક (₹)",
  houseIncome:
    "Annual family income from all sources (₹)|कुल सालाना पारिवारिक आय (₹)|कुटुंबाचे एकूण वार्षिक उत्पन्न (₹)|કુટુંબની કુલ વાર્ષિક આવક (₹)",
  scStudent:
    "Does the student have SC status?|क्या विद्यार्थी अनुसूचित जाति से है?|विद्यार्थी अनुसूचित जातीचा आहे का?|વિદ્યાર્થી અનુસૂચિત જાતિનો છે?",
  stStudent:
    "Does the student have ST status?|क्या विद्यार्थी अनुसूचित जनजाति से है?|विद्यार्थी अनुसूचित जमातीचा आहे का?|વિદ્યાર્થી અનુસૂચિત જનજાતિનો છે?",
  citizen:
    "Are you an Indian citizen?|क्या आप भारतीय नागरिक हैं?|तुम्ही भारतीय नागरिक आहात का?|શું તમે ભારતીય નાગરિક છો?",
  everTax:
    "Are you now or have you ever been an income tax payer?|क्या आप अभी या पहले आयकरदाता रहे हैं?|तुम्ही आता किंवा पूर्वी आयकरदाता होता का?|શું તમે હાલ કે પહેલાં આવકવેરો ભરતા હતા?",
  informal:
    "Do you work in the unorganised sector?|क्या आप असंगठित क्षेत्र में काम करते हैं?|तुम्ही असंघटित क्षेत्रात काम करता का?|શું તમે અસંગઠિત ક્ષેત્રમાં કામ કરો છો?",
  insured:
    "Are you covered by EPFO, ESIC or NPS?|क्या आप ईपीएफओ, ईएसआईसी या एनपीएस से जुड़े हैं?|तुम्ही ईपीएफओ, ईएसआयसी किंवा एनपीएसचे सदस्य आहात का?|શું તમે ઈપીએફઓ, ઈએસઆઈસી અથવા એનપીએસમાં છો?",
  earnings:
    "What is your own monthly income in rupees?|आपकी व्यक्तिगत मासिक कमाई कितने रुपये है?|तुमचे स्वतःचे मासिक उत्पन्न किती रुपये आहे?|તમારી પોતાની માસિક આવક કેટલા રૂપિયા છે?",

  bank: "Do you have an individual bank or post office account?|क्या आपका बैंक या डाकघर में व्यक्तिगत खाता है?|बँक किंवा पोस्टात वैयक्तिक खाते आहे का?|તમારું બેંક અથવા પોસ્ટમાં વ્યક્તિગત ખાતું છે?",
  debit:
    "Would you allow annual premium auto-debit? This answer gives no authorization.|सालाना प्रीमियम की स्वतः कटौती स्वीकार है? यह अनुमति नहीं है।|वार्षिक हप्ता आपोआप भरणे चालेल का? ही परवानगी नाही.|વાર્ષિક પ્રીમિયમ આપમેળે કપાય તે ચાલશે? આ મંજૂરી નથી.",
  family:
    "How many people live in your household, including you?|आपको मिलाकर परिवार में कितने लोग हैं?|तुमच्यासह घरात किती लोक आहेत?|તમારા સહિત ઘરમાં કેટલા લોકો છે?",
  children:
    "How many dependants are under 18?|कितने आश्रित 18 साल से छोटे हैं?|१८ वर्षांखालील किती अवलंबित आहेत?|૧૮ વર્ષથી ઓછી ઉંમરના કેટલા આશ્રિત છે?",
};
export const numeric = [
  "guardianIncome",
  "houseIncome",
  "earnings",
  "age",
  "annual",
  "monthly",
  "kcc",
  "pension",
  "land",
  "season",
  "total",
  "house",
  "family",
  "children",
  "busDistance",
];
export function valid(k: string, v: unknown) {
  if (!Object.hasOwn(questions, k) || typeof v !== "string") return false;
  if (!numeric.includes(k)) return v === "0" || v === "1";
  return (
    /^\d{1,11}(\.\d{1,2})?$/.test(v) &&
    (!["age", "family", "children"].includes(k) ||
      (Number.isInteger(+v) && +v <= 125 && (k !== "family" || +v > 0)))
  );
}
export type Extra = {
  title: string;
  url: string;
  rules: Record<string, [number, number]>;
  rev: number;
};
export function resolved(f: Facts) {
  const next = { ...f };
  const state = residence(f);
  if (state) next.resident = state;
  if (f._work === "Student" && f._category && f._category !== "Other") {
    next.scStudent = f._category === "SC" ? "1" : "0";
    next.stStudent = f._category === "ST" ? "1" : "0";
  }
  return next;
}
export function screen(input: Facts, extras: Extra[] = []) {
  const f = resolved(input);
  const rows: Array<
    Pick<Extra, "title" | "url" | "rev"> & {
      status: string;
      rules?: Extra["rules"];
    }
  > = schemes.map((title, i) => ({
    title,
    url: portals[i],
    status: assess(f, i).status,
    rev: 1,
  }));
  const extra: Extra[] = [
    {
      title:
        "PMSBY · Accident cover|PMSBY · दुर्घटना बीमा|PMSBY · अपघात विमा|PMSBY · અકસ્માત વીમો",
      url: "https://jansuraksha.gov.in/Forms-PMSBY.aspx",
      rules: { age: [18, 70], bank: [1, 1], debit: [1, 1] },
      rev: 1,
    },
    {
      title:
        "PMJJBY · Life cover|PMJJBY · जीवन बीमा|PMJJBY · जीवन विमा|PMJJBY · જીવન વીમો",
      url: "https://jansuraksha.gov.in/Forms-PMJJBY.aspx",
      rules: { age: [18, 50], bank: [1, 1], debit: [1, 1] },
      rev: 1,
    },
    {
      title: "Atal Pension Yojana|अटल पेंशन योजना|अटल पेन्शन योजना|અટલ પેન્શન યોજના",
      url: "https://financialservices.gov.in/atal-pension-yojana",
      rules: { age: [18, 40], bank: [1, 1], citizen: [1, 1], everTax: [0, 0] },
      rev: 1,
    },
    {
      title: "Jan Dhan · Basic account|जन धन खाता|जन धन खाते|જન ધન ખાતું",
      url: "https://www.pmjdy.gov.in/scheme",
      rules: { bank: [0, 0] },
      rev: 1,
    },
    {
      title:
        "PM Shram Yogi Maan-dhan|प्रधानमंत्री श्रम योगी मानधन|प्रधानमंत्री श्रम योगी मानधन|પ્રધાનમંત્રી શ્રમ યોગી માનધન",
      url: "https://www.labour.gov.in/offerings/schemes-and-services/details/pm-sym-QTOzATMtQWa",
      rules: {
        age: [18, 40],
        informal: [1, 1],
        earnings: [0, 15000],
        insured: [0, 0],
        tax: [0, 0],
        bank: [1, 1],
      },
      rev: 1,
    },
    {
      title:
        "PM Surya Ghar · Rooftop solar|पीएम सूर्य घर|पीएम सूर्य घर|પીએમ સૂર્ય ઘર",
      url: "https://www.pmsuryaghar.gov.in/",
      rules: { solar: [1, 1], grid: [1, 1] },
      rev: 1,
    },
    {
      title:
        "Post-matric scholarship · SC|मैट्रिक के बाद छात्रवृत्ति · SC|मॅट्रिकोत्तर शिष्यवृत्ती · SC|મેટ્રિક પછી શિષ્યવૃત્તિ · SC",
      url: "https://socialjustice.gov.in/index.php/schemes/25",
      rules: {
        postMatric: [1, 1],
        scStudent: [1, 1],
        guardianIncome: [0, 250000],
      },
      rev: 1,
    },
    {
      title:
        "Post-matric scholarship · ST|मैट्रिक के बाद छात्रवृत्ति · ST|मॅट्रिकोत्तर शिष्यवृत्ती · ST|મેટ્રિક પછી શિષ્યવૃત્તિ · ST",
      url: "https://tribal.nic.in/ScholarshiP.aspx",
      rules: {
        postMatric: [1, 1],
        stStudent: [1, 1],
        houseIncome: [0, 250000],
      },
      rev: 1,
    },

    {
      title: "PM-KISAN · Farm support|पीएम किसान|पीएम किसान|પીએમ કિસાન",
      url: "https://pmkisan.gov.in/",
      rules: { farmland: [1, 1], kisanClear: [1, 1], tax: [0, 0] },
      rev: 1,
    },
    {
      title:
        "Maharashtra · Majhi Ladki Bahin|महाराष्ट्र · माझी लाडकी बहीण|महाराष्ट्र · माझी लाडकी बहीण|મહારાષ્ટ્ર · લાડકી બહેન",
      url: "https://ladakibahin.maharashtra.gov.in/",
      rules: {
        woman: [1, 1],
        age: [21, 65],
        mhResident: [1, 1],
        houseIncome: [0, 250000],
        ladkiGroup: [1, 1],
        linkedBank: [1, 1],
        ladkiClear: [1, 1],
        tax: [0, 0],
      },
      rev: 1,
    },
    {
      title:
        "Jaipur city bus · Student concession (JCTSL)|जयपुर सिटी बस · विद्यार्थी किराया छूट (JCTSL)|जयपूर शहर बस · विद्यार्थी सवलत (JCTSL)|જયપુર સિટી બસ · વિદ્યાર્થી ભાડામાં છૂટ (JCTSL)",
      url: jaipurUrl,
      rules: {
        busRegular: [1, 1],
        busRoute: [1, 1],
        busDistance: [0.01, 75],
        busService: [1, 1],
        busDay: [1, 1],
      },
      rev: 20260201,
    },
    ...extras,
  ];
  for (const x of extra) {
    const tests = Object.entries(x.rules).map(([k, [min, max]]) =>
      !valid(k, f[k]) ? null : +f[k] >= min && +f[k] <= max,
    );
    rows.push({
      ...x,
      status: tests.includes(false)
        ? "excluded"
        : tests.includes(null)
          ? "missing"
          : "possible",
    });
  }
  return rows;
}

// One decision path for the browser, scheduled scans and server-side checks.
export function assessment(input: Facts, extras: Extra[] = []) {
  const f = resolved(input);
  const targets = f._focus?.split("|");
  const rows = screen(f, extras)
    .map((row, i) => ({ ...row, i }))
    .filter((row) =>
      targets
        ? targets.includes(row.url)
        : row.url === jaipurUrl
          ? f.busRegular !== undefined ||
            (f._work === "Student" &&
              /^(jaipur|जयपुर|जयपूर|જયપુર)$/i.test(f._district || ""))
          : row.i === 10
            ? f._work === "Farmer" || f.farmland === "1"
            : row.i === 11
              ? f.mhResident === "1" ||
                f._state === "Maharashtra" ||
                f._domicile === "Maharashtra"
              : row.i === 7
                ? f.solar === "1"
                : row.i === 8 || row.i === 9
                  ? f.postMatric === "1" || f._work === "Student"
                  : true,
    );
  const needed = new Set<string>();
  for (const row of rows) {
    if (row.status !== "missing") continue;
    if (row.i < 2)
      for (const item of assess(f, row.i).missing) needed.add(item.key);
    else
      for (const key of Object.keys(row.rules || {}))
        if (!valid(key, f[key])) needed.add(key);
  }
  const complete =
    rows.length > 0 && (needed.size === 0 || f._discovery === "1");
  return {
    suggestions: complete
      ? rows.filter((r) => r.status === "missing" || r.status === "review")
      : [],
    needed: [...needed],
    complete,
    matches: complete ? rows.filter((r) => r.status === "possible") : [],
    manual: complete && rows.some((r) => r.status === "review"),
  };
}

// Only public, reviewed scheme URLs can define the scope of a saved check.
export function validFocus(value: unknown, extras: Extra[] = []) {
  if (typeof value !== "string" || !value || value.length > 3000) return false;
  const allowed = new Set(screen({}, extras).map((row) => row.url));
  const targets = value.split("|");
  return targets.length <= 12 && targets.every((url) => allowed.has(url));
}

// A saved profile can match more than the user's most recent conversation.
export function monitoring(f: Facts, extras: Extra[] = []) {
  if (f._discovery !== "1" || !f._focus) return assessment(f, extras);
  const all = { ...f };
  delete all._focus;
  const broad = assessment(all, extras),
    focused = assessment(f, extras);
  const combined = new Map(
    [...broad.matches, ...focused.matches].map((r) => [r.url, r]),
  );
  return { ...broad, matches: [...combined.values()] };
}
