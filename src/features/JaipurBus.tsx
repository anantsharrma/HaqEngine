import { ExternalLink } from "lucide-react";
import React from "react";

const orders =
  "https://transport.rajasthan.gov.in/content/dam/transport/jaipurbus/pdf/TrafficOrders/";
const questions = [
  "Are you a regular school, college or university student in Jaipur? Coaching alone and distance learning do not count.|क्या आप जयपुर में स्कूल, कॉलेज या विश्वविद्यालय के नियमित विद्यार्थी हैं? सिर्फ कोचिंग या दूरस्थ पढ़ाई मान्य नहीं है।|तुम्ही जयपूरमध्ये शाळा, महाविद्यालय किंवा विद्यापीठात नियमित विद्यार्थी आहात का? फक्त शिकवणी किंवा दूरस्थ शिक्षण मान्य नाही.|શું તમે જયપુરની શાળા, કૉલેજ કે યુનિવર્સિટીના નિયમિત વિદ્યાર્થી છો? માત્ર કોચિંગ કે દૂરસ્થ અભ્યાસ માન્ય નથી.",
  "Is this a trip between your Jaipur home and institution, within 75 km, on an ordinary non-AC JCTSL bus?|क्या आप जयपुर में घर और शिक्षण संस्थान के बीच 75 किमी तक का सफ़र JCTSL की साधारण नॉन-एसी बस से करते हैं?|जयपूरमधील घर आणि शिक्षणसंस्था यांदरम्यान ७५ किमीपर्यंतचा प्रवास तुम्ही JCTSL च्या साध्या नॉन-एसी बसने करता का?|શું તમે જયપુરમાં ઘર અને શિક્ષણ સંસ્થા વચ્ચે ૭૫ કિમી સુધી JCTSLની સામાન્ય નોન-એસી બસમાં મુસાફરી કરો છો?",
  "Is it a teaching day with no government or declared education holiday?|क्या उस दिन पढ़ाई है और कोई सरकारी या घोषित शैक्षणिक छुट्टी नहीं है?|त्या दिवशी वर्ग आहेत आणि शासकीय किंवा जाहीर शैक्षणिक सुट्टी नाही ना?|શું તે દિવસે વર્ગ છે અને સરકારી કે જાહેર કરેલી શૈક્ષણિક રજા નથી?",
];
export function asksJaipurBus(text: string) {
  return (
    /jaipur|जयपुर|जयपूर|જયપુર|jctsl/i.test(text) &&
    /\bbus(?:es)?\b|बस|બસ|jctsl/i.test(text) &&
    /student|college|school|vidyarth|chhatra|विद्यार्थ|छात्र|स्कूल|कॉलेज|महाविद्यालय|शाळा|વિદ્યાર્થી|કૉલેજ|કોલેજ|શાળા/i.test(
      text,
    )
  );
}
export function JaipurBus({
  t,
  answers,
  set,
}: {
  t: (s: string) => string;
  answers: string[];
  set: (next: string[]) => void;
}) {
  const step = answers.findIndex((v) => !v);
  const excluded = answers.includes("no");
  return (
    <section className="panel jaipur" aria-live="polite">
      <h2>
        {t(
          "Jaipur city bus · Student concession|जयपुर सिटी बस · विद्यार्थी किराया छूट|जयपूर शहर बस · विद्यार्थी सवलत|જયપુર સિટી બસ · વિદ્યાર્થી ભાડામાં છૂટ",
        )}
      </h2>
      {excluded ? (
        <p>
          {t(
            "This trip falls outside this check. Confirm exceptions with JCTSL.|इस सफ़र के लिए शर्तें पूरी नहीं हुईं। अपवाद के लिए JCTSL से पूछें।|या प्रवासासाठी अटी पूर्ण झाल्या नाहीत. अपवादांसाठी JCTSL कडे विचारा.|આ મુસાફરી માટે શરતો પૂરી થઈ નથી. અપવાદ માટે JCTSLને પૂછો.",
          )}
        </p>
      ) : step >= 0 ? (
        <>
          <p>{t(questions[step])}</p>
          <div className="busChoices">
            {["yes", "no"].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => set(answers.map((a, i) => (i === step ? v : a)))}
              >
                {t(v === "yes" ? "Yes|हाँ|होय|હા" : "No|नहीं|नाही|ના")}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p>
          {t(
            "Potential concession. From 1 February 2026, show the conductor both your valid student ID or smart card and the physical Schedule III certified by your institution. Confirm the latest rules with JCTSL.|छूट मिल सकती है। 1 फ़रवरी 2026 से कंडक्टर को वैध विद्यार्थी आईडी या स्मार्ट कार्ड और संस्थान से प्रमाणित शिड्यूल III की कागज़ी प्रति दोनों दिखाएँ। ताज़ा नियम JCTSL से पूछें।|सवलत मिळू शकते. १ फेब्रुवारी २०२६ पासून वाहकाला वैध विद्यार्थी ओळखपत्र किंवा स्मार्ट कार्ड आणि संस्थेने प्रमाणित केलेली शेड्यूल III ची कागदी प्रत दाखवा. ताजे नियम JCTSL कडे तपासा.|છૂટ મળી શકે છે. ૧ ફેબ્રુઆરી ૨૦૨૬થી કંડક્ટરને માન્ય વિદ્યાર્થી ઓળખપત્ર કે સ્માર્ટ કાર્ડ અને સંસ્થાએ પ્રમાણિત કરેલી શિડ્યૂલ IIIની કાગળની નકલ બંને બતાવો. તાજા નિયમો JCTSL પાસે તપાસો.",
          )}
        </p>
      )}
      {answers[0] && (
        <button type="button" onClick={() => set(["", "", ""])}>
          {t("Start over|फिर जाँचें|पुन्हा तपासा|ફરી તપાસો")}
        </button>
      )}
      <p>
        <a
          href={orders + "D-6163%20Student%20Concession%20Order%2007.01.26.pdf"}
          target="_blank"
          rel="noreferrer"
        >
          {t(
            "2026 order and Schedule III form|2026 का आदेश और शिड्यूल III फ़ॉर्म|२०२६ चा आदेश आणि शेड्यूल III अर्ज|૨૦૨૬નો આદેશ અને શિડ્યૂલ III ફોર્મ",
          )}{" "}
          <ExternalLink aria-hidden="true" size={16} />
        </a>
      </p>
      <a
        href={orders + "Student%20Conn.%20Guidelines.pdf"}
        target="_blank"
        rel="noreferrer"
      >
        {t("2024 guidelines|2024 के नियम|२०२४ चे नियम|૨૦૨૪ના નિયમો")} <ExternalLink aria-hidden="true" size={16} />
      </a>
    </section>
  );
}
