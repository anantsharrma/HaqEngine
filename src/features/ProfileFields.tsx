import { digits, optionLabel } from "../services/vernacular";
import React from "react";
import { profileFields, profileKeys } from "../services/profile";
import { questions, numeric } from "../services/catalog";
import type { Facts } from "../rules";

export function ProfileFields({
  facts,
  initial,
  change,
  t,
}: {
  facts: Facts;
  initial: Facts;
  change: (f: Facts) => void;
  t: (s: string) => string;
}) {
  function update(k: string, v: string) {
    const next = { ...facts };
    if (v) next[k] = v;
    else delete next[k];
    if (k === "_state" || k === "_domicile") delete next.resident;
    change(next);
  }
  const empty = t("Skip|छोड़ें|वगळा|છોડો");
  function field(k: string) {
    const [label, choices] = profileFields[k];
    return (
      <label key={k}>
        {t(label)}
        {choices ? (
          <select
            value={facts[k] || ""}
            onChange={(e) => update(k, e.target.value)}
          >
            <option value="">{empty}</option>
            {choices.map((c) => (
              <option key={c} value={c}>
                {optionLabel(c, t)}
              </option>
            ))}
          </select>
        ) : (
          <input
            autoComplete="off"
            maxLength={54}
            value={facts[k] || ""}
            placeholder={empty}
            onChange={(e) => update(k, e.target.value)}
          />
        )}
      </label>
    );
  }
  return (
    <div className="profileFields">
      <details open={!!facts._state || !!facts._domicile}>
        <summary>
          {t(
            "Residence & work · optional|निवास और काम · वैकल्पिक|निवास व काम · ऐच्छिक|રહેઠાણ અને કામ · વૈકલ્પિક",
          )}
        </summary>
        <p>
          {t(
            "Use the applicant’s details. Give a district, never a street address. Hometown and domicile can differ.|आवेदक का जिला दें, पूरा पता नहीं।|जिल्हा द्या, पूर्ण पत्ता नको.|જિલ્લો જણાવો, પૂરું સરનામું નહીં.",
          )}
        </p>
        {Object.keys(profileFields).slice(0, 6).map(field)}
      </details>
      <details>
        <summary>
          {t(
            "Add household details|परिवार की जानकारी|कुटुंबाची माहिती|કુટુંબની માહિતી",
          )}
        </summary>
        {profileKeys
          .filter((k) => !(k in initial))
          .map((k) => (
            <label key={k}>
              {t(questions[k as keyof typeof questions])}
              {numeric.includes(k) ? (
                <input
                  inputMode="decimal"
                  value={facts[k] || ""}
                  onChange={(e) => update(k, digits(e.target.value))}
                />
              ) : (
                <select
                  defaultValue=""
                  onChange={(e) => update(k, e.target.value)}
                >
                  <option value="">{empty}</option>
                  <option value="1">{t("Yes|हाँ|होय|હા")}</option>
                  <option value="0">{t("No|नहीं|नाही|ના")}</option>
                </select>
              )}
            </label>
          ))}
      </details>
      <details>
        <summary>
          {t(
            "Community details · optional|समुदाय · वैकल्पिक|समुदाय · ऐच्छिक|સમુદાય · વૈકલ્પિક",
          )}
        </summary>
        <p>
          {t(
            "Only provide your own details. Category can narrow student schemes. Religion and ethnicity have no active rule. Leave them blank if you prefer. Save & monitor stores these fields encrypted.|अपनी जानकारी ही दें। धर्म और जातीय पहचान अभी मिलान में उपयोग नहीं होते। सहेजने पर जानकारी एन्क्रिप्ट होगी।|धर्म आणि जातीय ओळख सध्या वापरली जात नाही. जतन केलेली माहिती कूटबद्ध होते.|ધર્મ અને ઓળખ હાલમાં વપરાતા નથી. સાચવેલી માહિતી એન્ક્રિપ્ટ થાય છે.",
          )}
        </p>
        {Object.keys(profileFields).slice(6).map(field)}
      </details>
    </div>
  );
}
