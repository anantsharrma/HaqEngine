import { ExternalLink } from "lucide-react";
import React from "react";

const orders =
  "https://transport.rajasthan.gov.in/content/dam/transport/jaipurbus/pdf/TrafficOrders/";
export function asksJaipurBus(text: string) {
  return (
    /jaipur|जयपुर|जयपूर|જયપુર|jctsl/i.test(text) &&
    /\bbus(?:es)?\b|बस|બસ|jctsl/i.test(text) &&
    /student|college|school|vidyarth|chhatra|विद्यार्थ|छात्र|स्कूल|कॉलेज|महाविद्यालय|शाळा|વિદ્યાર્થી|કૉલેજ|કોલેજ|શાળા/i.test(
      text,
    )
  );
}
export function BusOrders({ t }: { t: (s: string) => string }) {
  return (
    <div className="jaipur">
      <p>
        {t(
          "From 1 February 2026, show the conductor your valid student ID or smart card and the paper Schedule III certified by your institution. See page 2. Confirm current service and holiday rules with JCTSL.|1 फ़रवरी 2026 से कंडक्टर को वैध विद्यार्थी आईडी या स्मार्ट कार्ड और संस्थान से प्रमाणित शिड्यूल III की कागज़ी प्रति दिखाएँ। फ़ॉर्म पेज 2 पर है। ताज़ा नियम JCTSL से पूछें।|१ फेब्रुवारी २०२६ पासून वाहकाला वैध विद्यार्थी ओळखपत्र किंवा स्मार्ट कार्ड आणि संस्थेने प्रमाणित केलेली शेड्यूल III ची कागदी प्रत दाखवा. अर्ज पान २ वर आहे. नियम JCTSL कडे तपासा.|૧ ફેબ્રુઆરી ૨૦૨૬થી કંડક્ટરને વિદ્યાર્થી ઓળખપત્ર કે સ્માર્ટ કાર્ડ અને સંસ્થાએ પ્રમાણિત કરેલી શિડ્યૂલ IIIની કાગળની નકલ બતાવો. ફોર્મ પાન ૨ પર છે. નિયમો JCTSL પાસે તપાસો.",
        )}
      </p>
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
        {t("2024 guidelines|2024 के नियम|२०२४ चे नियम|૨૦૨૪ના નિયમો")}{" "}
        <ExternalLink aria-hidden="true" size={16} />
      </a>
    </div>
  );
}
