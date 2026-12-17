import { questions } from "./catalog.ts";
import { translate } from "../rules.ts";
const intro: Record<string, string> = {
  situation:
    "Tell me about your situation. What would you like help with?|अपनी स्थिति बताइए। किस मदद की ज़रूरत है?|तुमची परिस्थिती सांगा. काय मदत हवी आहे?|તમારી પરિસ્થિતિ જણાવો. કઈ મદદ જોઈએ છે?",
  age: "How old are you?|आपकी उम्र कितनी है?|तुमचे वय किती आहे?|તમારી ઉંમર કેટલી છે?",
  woman:
    "Is the applicant a woman?|क्या आवेदक महिला हैं?|अर्जदार महिला आहे का?|અરજદાર મહિલા છે?",
  resident:
    "Do you live in Haryana and have Haryana domicile?|क्या आप हरियाणा में रहते हैं और वहाँ के मूल निवासी हैं?|तुम्ही हरियाणात राहता आणि तिथले अधिवासी आहात का?|શું તમે હરિયાણામાં રહો છો અને ત્યાંના મૂળ નિવાસી છો?",
  lpg: "Does anyone in your household already have an LPG connection?|क्या आपके परिवार में किसी के पास LPG कनेक्शन है?|घरी कुणाकडे LPG जोडणी आहे का?|ઘરમાં કોઈની પાસે LPG કનેક્શન છે?",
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
