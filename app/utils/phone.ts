// International phone numbers for sign-up and sign-in. The API stores numbers in E.164 ("+919876543210") and accepts
// any country (backend src/common/phone.ts mirrors these rules). Visitors pick a country code, or type a full
// "+<country code>" number, which then wins over the picker.

/** E.164: "+" then 8 to 15 digits, country code never starting with 0. */
export const E164 = /^\+[1-9]\d{7,14}$/;

export interface DialCode { iso: string; name: string; dial: string }

/** Dialling codes for the countries our visitors come from, then the rest alphabetically by region. */
export const DIAL_CODES: DialCode[] = [
  { iso: "GH", name: "Ghana", dial: "+233" },
  { iso: "NG", name: "Nigeria", dial: "+234" },
  { iso: "KE", name: "Kenya", dial: "+254" },
  { iso: "UG", name: "Uganda", dial: "+256" },
  { iso: "TZ", name: "Tanzania", dial: "+255" },
  { iso: "IN", name: "India", dial: "+91" },
  { iso: "PK", name: "Pakistan", dial: "+92" },
  { iso: "BD", name: "Bangladesh", dial: "+880" },
  { iso: "ZA", name: "South Africa", dial: "+27" },
  { iso: "ZM", name: "Zambia", dial: "+260" },
  { iso: "RW", name: "Rwanda", dial: "+250" },
  { iso: "ET", name: "Ethiopia", dial: "+251" },
  { iso: "CM", name: "Cameroon", dial: "+237" },
  { iso: "CI", name: "Côte d'Ivoire", dial: "+225" },
  { iso: "SN", name: "Senegal", dial: "+221" },
  { iso: "SL", name: "Sierra Leone", dial: "+232" },
  { iso: "LR", name: "Liberia", dial: "+231" },
  { iso: "GM", name: "Gambia", dial: "+220" },
  { iso: "BF", name: "Burkina Faso", dial: "+226" },
  { iso: "TG", name: "Togo", dial: "+228" },
  { iso: "BJ", name: "Benin", dial: "+229" },
  { iso: "ML", name: "Mali", dial: "+223" },
  { iso: "NE", name: "Niger", dial: "+227" },
  { iso: "CD", name: "DR Congo", dial: "+243" },
  { iso: "MZ", name: "Mozambique", dial: "+258" },
  { iso: "MW", name: "Malawi", dial: "+265" },
  { iso: "ZW", name: "Zimbabwe", dial: "+263" },
  { iso: "EG", name: "Egypt", dial: "+20" },
  { iso: "MA", name: "Morocco", dial: "+212" },
  { iso: "NP", name: "Nepal", dial: "+977" },
  { iso: "LK", name: "Sri Lanka", dial: "+94" },
  { iso: "AE", name: "United Arab Emirates", dial: "+971" },
  { iso: "SA", name: "Saudi Arabia", dial: "+966" },
  { iso: "QA", name: "Qatar", dial: "+974" },
  { iso: "GB", name: "United Kingdom", dial: "+44" },
  { iso: "IE", name: "Ireland", dial: "+353" },
  { iso: "FR", name: "France", dial: "+33" },
  { iso: "DE", name: "Germany", dial: "+49" },
  { iso: "NL", name: "Netherlands", dial: "+31" },
  { iso: "BE", name: "Belgium", dial: "+32" },
  { iso: "ES", name: "Spain", dial: "+34" },
  { iso: "PT", name: "Portugal", dial: "+351" },
  { iso: "IT", name: "Italy", dial: "+39" },
  { iso: "US", name: "United States / Canada", dial: "+1" },
];

/** Strip spaces, dashes, dots and brackets ("(0)" trunk too); a leading "00" becomes "+". */
function compact(raw: string): string {
  let s = raw.trim().replace(/\(0\)/g, "").replace(/[\s\-.()\u00a0]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  return s;
}

/** A typed full international number ("+91 98765 43210", "0091...") in E.164, or null. */
export function normalizePhone(raw: string): string | null {
  const s = compact(raw ?? "");
  return E164.test(s) ? s : null;
}

/**
 * The E.164 number from the country picker and the typed number, or null when it is not valid.
 * A typed "+<code>..." or "00<code>..." number is used as is (picker ignored); otherwise one leading trunk 0 is
 * dropped ("024 123 4567" with +233 -> "+233241234567").
 */
export function buildE164(dial: string, typed: string): string | null {
  const s = compact(typed ?? "");
  if (!s) return null;
  if (s.startsWith("+")) return E164.test(s) ? s : null;
  if (!/^\d+$/.test(s) || !/^\+[1-9]\d{0,3}$/.test(dial)) return null;
  const full = dial + s.replace(/^0/, "");
  return E164.test(full) ? full : null;
}

// Time zone -> likely country, used only to pre-select the picker (the visitor can change it).
const TZ_COUNTRY: Record<string, string> = {
  "Africa/Accra": "GH", "Africa/Lagos": "NG", "Africa/Nairobi": "KE", "Africa/Kampala": "UG", "Africa/Dar_es_Salaam": "TZ",
  "Asia/Kolkata": "IN", "Asia/Calcutta": "IN", "Asia/Karachi": "PK", "Asia/Dhaka": "BD", "Africa/Johannesburg": "ZA",
  "Africa/Lusaka": "ZM", "Africa/Kigali": "RW", "Africa/Addis_Ababa": "ET", "Africa/Douala": "CM", "Africa/Abidjan": "CI",
  "Africa/Dakar": "SN", "Africa/Freetown": "SL", "Africa/Monrovia": "LR", "Africa/Banjul": "GM", "Africa/Ouagadougou": "BF",
  "Africa/Lome": "TG", "Africa/Porto-Novo": "BJ", "Africa/Bamako": "ML", "Africa/Niamey": "NE", "Africa/Kinshasa": "CD",
  "Africa/Lubumbashi": "CD", "Africa/Maputo": "MZ", "Africa/Blantyre": "MW", "Africa/Harare": "ZW", "Africa/Cairo": "EG",
  "Africa/Casablanca": "MA", "Asia/Kathmandu": "NP", "Asia/Colombo": "LK", "Asia/Dubai": "AE", "Asia/Riyadh": "SA",
  "Asia/Qatar": "QA", "Europe/London": "GB", "Europe/Dublin": "IE", "Europe/Paris": "FR", "Europe/Berlin": "DE",
  "Europe/Amsterdam": "NL", "Europe/Brussels": "BE", "Europe/Madrid": "ES", "Europe/Lisbon": "PT", "Europe/Rome": "IT",
};

/** Dialling code to pre-select for a time zone, or `fallback` when the zone is unknown. */
export function dialForTimeZone(tz: string | undefined, fallback = "+233"): string {
  const iso = tz ? TZ_COUNTRY[tz] : undefined;
  if (!iso && tz?.startsWith("America/")) return "+1";
  return DIAL_CODES.find((c) => c.iso === iso)?.dial ?? fallback;
}

/** Sign-in identifier: emails as typed (trimmed); a full international phone number in E.164; anything else trimmed. */
export function normalizeIdentifier(raw: string): string {
  const v = (raw ?? "").trim();
  if (v.includes("@")) return v;
  return normalizePhone(v) ?? v;
}
