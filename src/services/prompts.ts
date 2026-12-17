import { questions } from "./catalog.ts";
import { translate } from "../rules.ts";
const intro: Record<string, string> = {
  skipped:
    "Return to skipped questions.|छोड़े सवाल पूरे करें।|वगळलेले प्रश्न पूर्ण करा.|છોડેલા પ્રશ્નો પૂરા કરો.",
  documents:
    "Let’s check your documents.|दस्तावेज़ जाँचें।|कागदपत्रे तपासूया.|દસ્તાવેજ તપાસો.",
  complete:
    "Your screening is complete.|आपकी जाँच पूरी हुई।|तपासणी पूर्ण झाली.|તમારી તપાસ પૂર્ણ થઈ.",
  possible: "Potential match.|संभावित पात्रता।|संभाव्य पात्रता.|સંભવિત પાત્રતા.",
  excluded: "Exclusion found.|अपात्रता की शर्त।|अपात्रतेची अट.|બાકાત રાખવાની શરત.",
  review:
    "Manual review needed.|मानव समीक्षा आवश्यक है।|पडताळणी आवश्यक आहे.|સમીક્ષા જરૂરી છે.",

  situation:
    "Tell me about your situation. What would you like help with?|अपनी स्थिति बताइए। किस मदद की ज़रूरत है?|तुमची परिस्थिती सांगा. काय मदत हवी आहे?|તમારી પરિસ્થિતિ જણાવો. કઈ મદદ જોઈએ છે?",
  age: "How old are you?|आपकी उम्र कितनी है?|तुमचे वय किती आहे?|તમારી ઉંમર કેટલી છે?",
  woman:
    "Is the applicant a woman?|क्या आवेदक महिला हैं?|अर्जदार महिला आहे का?|અરજદાર મહિલા છે?",
  resident:
    "Do you live in Haryana and have Haryana domicile?|क्या आप हरियाणा में रहते हैं और वहाँ के मूल निवासी हैं?|तुम्ही हरियाणात राहता आणि तिथले अधिवासी आहात का?|શું તમે હરિયાણામાં રહો છો અને ત્યાંના મૂળ નિવાસી છો?",
  lpg: "Does anyone in your household already have an LPG connection?|क्या आपके परिवार में किसी के पास LPG कनेक्शन है?|घरी कुणाकडे LPG जोडणी आहे का?|ઘરમાં કોઈની પાસે LPG કનેક્શન છે?",
  monthly:
    "What does the highest earner in your household make per month, in rupees?|घर में सबसे अधिक कमाने वाले की मासिक आय कितनी है?|घरातील सर्वाधिक मासिक कमाई किती आहे?|ઘરમાં સૌથી વધુ માસિક કમાણી કેટલી છે?",
  pension:
    "How much monthly pension or annuity do you receive? Say zero if none.|मासिक पेंशन या वार्षिकी कितनी है? नहीं मिलती तो शून्य कहें।|दरमहा किती पेन्शन मिळते? नसल्यास शून्य सांगा.|દર મહિને કેટલું પેન્શન મળે છે? ન મળે તો શૂન્ય કહો.",
  kcc: "What is your Kisan Credit Card limit in rupees? Say zero if none.|किसान क्रेडिट कार्ड की सीमा कितने रुपये है? नहीं है तो शून्य कहें।|किसान क्रेडिट कार्डची मर्यादा किती रुपये आहे? नसल्यास शून्य सांगा.|કિસાન ક્રેડિટ કાર્ડની મર્યાદા કેટલા રૂપિયા છે? ન હોય તો શૂન્ય કહો.",
  annual:
    "What is your total yearly income including your spouse’s income?|आपकी और जीवनसाथी की कुल सालाना आय क्या है?|जोडीदारासह वार्षिक उत्पन्न किती आहे?|જીવનસાથી સાથે તમારી વાર્ષિક આવક કેટલી છે?",
};

export function questionText(key: string, l: number) {
  const text = Object.hasOwn(intro, key)
    ? intro[key]
    : Object.hasOwn(questions, key)
      ? questions[key as keyof typeof questions]
      : null;
  return text ? translate(l)(text) : "";
}
