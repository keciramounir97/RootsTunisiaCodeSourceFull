/**
 * Country normalization, IP/header/timezone extraction, and Palestine mapping
 * for first-party and Google Analytics reporting.
 *
 * All ISO-3166-1 alpha-2 codes are supported; IL / Israel is normalized to PS / Palestine.
 */

const INVALID_CODES = new Set(["XX", "ZZ", "T1", "A1", "A2", "O1", "EU", "AP", ""]);

export const COUNTRY_NAMES_EN: Record<string, string> = {
  AF: "Afghanistan", AL: "Albania", DZ: "Algeria", AD: "Andorra", AO: "Angola",
  AG: "Antigua and Barbuda", AR: "Argentina", AM: "Armenia", AU: "Australia", AT: "Austria",
  AZ: "Azerbaijan", BS: "Bahamas", BH: "Bahrain", BD: "Bangladesh", BB: "Barbados",
  BY: "Belarus", BE: "Belgium", BZ: "Belize", BJ: "Benin", BT: "Bhutan",
  BO: "Bolivia", BA: "Bosnia and Herzegovina", BW: "Botswana", BR: "Brazil", BN: "Brunei",
  BG: "Bulgaria", BF: "Burkina Faso", BI: "Burundi", CV: "Cabo Verde", KH: "Cambodia",
  CM: "Cameroon", CA: "Canada", CF: "Central African Republic", TD: "Chad", CL: "Chile",
  CN: "China", CO: "Colombia", KM: "Comoros", CG: "Congo", CD: "Democratic Republic of the Congo",
  CR: "Costa Rica", CI: "Côte d'Ivoire", HR: "Croatia", CU: "Cuba", CY: "Cyprus",
  CZ: "Czechia", DK: "Denmark", DJ: "Djibouti", DM: "Dominica", DO: "Dominican Republic",
  EC: "Ecuador", EG: "Egypt", SV: "El Salvador", GQ: "Equatorial Guinea", ER: "Eritrea",
  EE: "Estonia", SZ: "Eswatini", ET: "Ethiopia", FJ: "Fiji", FI: "Finland",
  FR: "France", GA: "Gabon", GM: "Gambia", GE: "Georgia", DE: "Germany",
  GH: "Ghana", GR: "Greece", GD: "Grenada", GT: "Guatemala", GN: "Guinea",
  GW: "Guinea-Bissau", GY: "Guyana", HT: "Haiti", HN: "Honduras", HK: "Hong Kong",
  HU: "Hungary", IS: "Iceland", IN: "India", ID: "Indonesia", IR: "Iran",
  IQ: "Iraq", IE: "Ireland", IT: "Italy", JM: "Jamaica", JP: "Japan",
  JO: "Jordan", KZ: "Kazakhstan", KE: "Kenya", KI: "Kiribati", KP: "North Korea",
  KR: "South Korea", KW: "Kuwait", KG: "Kyrgyzstan", LA: "Laos", LV: "Latvia",
  LB: "Lebanon", LS: "Lesotho", LR: "Liberia", LY: "Libya", LI: "Liechtenstein",
  LT: "Lithuania", LU: "Luxembourg", MO: "Macao", MG: "Madagascar", MW: "Malawi",
  MY: "Malaysia", MV: "Maldives", ML: "Mali", MT: "Malta", MH: "Marshall Islands",
  MR: "Mauritania", MU: "Mauritius", MX: "Mexico", FM: "Micronesia", MD: "Moldova",
  MC: "Monaco", MN: "Mongolia", ME: "Montenegro", MA: "Morocco", MZ: "Mozambique",
  MM: "Myanmar", NA: "Namibia", NR: "Nauru", NP: "Nepal", NL: "Netherlands",
  NZ: "New Zealand", NI: "Nicaragua", NE: "Niger", NG: "Nigeria", MK: "North Macedonia",
  NO: "Norway", OM: "Oman", PK: "Pakistan", PW: "Palau", PS: "Palestine",
  PA: "Panama", PG: "Papua New Guinea", PY: "Paraguay", PE: "Peru", PH: "Philippines",
  PL: "Poland", PT: "Portugal", PR: "Puerto Rico", QA: "Qatar", RO: "Romania",
  RU: "Russia", RW: "Rwanda", KN: "Saint Kitts and Nevis", LC: "Saint Lucia",
  VC: "Saint Vincent and the Grenadines", WS: "Samoa", SM: "San Marino",
  ST: "São Tomé and Príncipe", SA: "Saudi Arabia", SN: "Senegal", RS: "Serbia",
  SC: "Seychelles", SL: "Sierra Leone", SG: "Singapore", SK: "Slovakia", SI: "Slovenia",
  SB: "Solomon Islands", SO: "Somalia", ZA: "South Africa", SS: "South Sudan", ES: "Spain",
  LK: "Sri Lanka", SD: "Sudan", SR: "Suriname", SE: "Sweden", CH: "Switzerland",
  SY: "Syria", TW: "Taiwan", TJ: "Tajikistan", TZ: "Tanzania", TH: "Thailand",
  TL: "Timor-Leste", TG: "Togo", TO: "Tonga", TT: "Trinidad and Tobago", TN: "Tunisia",
  TR: "Turkey", TM: "Turkmenistan", TV: "Tuvalu", UG: "Uganda", UA: "Ukraine",
  AE: "United Arab Emirates", GB: "United Kingdom", US: "United States", UY: "Uruguay",
  UZ: "Uzbekistan", VU: "Vanuatu", VA: "Vatican City", VE: "Venezuela", VN: "Vietnam",
  YE: "Yemen", ZM: "Zambia", ZW: "Zimbabwe", XK: "Kosovo",
};

const NAME_TO_CODE = new Map<string, string>();
for (const [code, name] of Object.entries(COUNTRY_NAMES_EN)) {
  NAME_TO_CODE.set(name.toLowerCase(), code);
}
// Common aliases returned by GA4 / GeoIP providers
const EXTRA_ALIASES: Record<string, string> = {
  israel: "PS",
  "state of palestine": "PS",
  "palestinian territory": "PS",
  "palestinian territories": "PS",
  "occupied palestinian territory": "PS",
  "west bank": "PS",
  gaza: "PS",
  uk: "GB",
  "great britain": "GB",
  usa: "US",
  "united states of america": "US",
  "czech republic": "CZ",
  "ivory coast": "CI",
  "cote d'ivoire": "CI",
  türkiye: "TR",
  turkiye: "TR",
  "russian federation": "RU",
  "korea, republic of": "KR",
  "viet nam": "VN",
  "syrian arab republic": "SY",
  "iran, islamic republic of": "IR",
  "cape verde": "CV",
  "eswatini": "SZ",
  swaziland: "SZ",
  uae: "AE",
  tunisie: "TN",
  egypte: "EG",
  égypte: "EG",
  algérie: "DZ",
  algerie: "DZ",
  maroc: "MA",
  libye: "LY",
  palestine: "PS",
};
for (const [alias, code] of Object.entries(EXTRA_ALIASES)) {
  NAME_TO_CODE.set(alias, code);
}

/** Normalize an ISO-2 country code or GA4 country name into a canonical ISO-2 code (IL -> PS). */
export function normalizeCountryCode(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed === "(not set)" || trimmed === "—") return null;

  const upper = trimmed.toUpperCase();
  if (/^[A-Z]{2}$/.test(upper)) {
    if (INVALID_CODES.has(upper)) return null;
    if (upper === "IL") return "PS";
    if (COUNTRY_NAMES_EN[upper]) return upper;
    return null;
  }

  const lower = trimmed.toLowerCase();
  if (lower.includes("israel") || lower.includes("palestin")) return "PS";
  return NAME_TO_CODE.get(lower) || null;
}

export function normalizeCountryLabel(rawName?: string | null, code?: string | null): string {
  const normalizedCode = normalizeCountryCode(code) || normalizeCountryCode(rawName);
  if (normalizedCode === "PS") return "Palestine";
  if (normalizedCode && COUNTRY_NAMES_EN[normalizedCode]) {
    return COUNTRY_NAMES_EN[normalizedCode];
  }
  const clean = String(rawName || "").trim();
  if (/israel|palestin/i.test(clean)) return "Palestine";
  return clean || "Unknown";
}

/** DB & GA4 filter codes corresponding to a normalized country selection. */
export function countryCodesForFilter(raw?: string | null): string[] {
  const code = normalizeCountryCode(raw);
  if (!code) return [];
  if (code === "PS") return ["PS", "IL"];
  return [code];
}

const COUNTRY_HEADERS = [
  "cf-ipcountry",
  "x-vercel-ip-country",
  "cloudfront-viewer-country",
  "x-country-code",
  "x-geo-country",
  "x-geoip-country",
  "geoip_country_code",
  "x-appengine-country",
  "fastly-client-country",
];

export function extractCountryFromHeaders(headers?: Record<string, unknown> | null): string | null {
  if (!headers || typeof headers !== "object") return null;
  for (const key of COUNTRY_HEADERS) {
    const val = headers[key] ?? headers[key.toUpperCase()];
    const raw = Array.isArray(val) ? val[0] : val;
    const code = normalizeCountryCode(typeof raw === "string" ? raw : null);
    if (code) return code;
  }
  return null;
}

const TZ_TO_COUNTRY: Record<string, string> = {
  "Africa/Tunis": "TN",
  "Africa/Cairo": "EG",
  "Africa/Algiers": "DZ",
  "Africa/Casablanca": "MA",
  "Africa/Tripoli": "LY",
  "Africa/Khartoum": "SD",
  "Africa/Nouakchott": "MR",
  "Africa/Johannesburg": "ZA",
  "Africa/Lagos": "NG",
  "Africa/Nairobi": "KE",
  "Africa/Addis_Ababa": "ET",
  "Africa/Accra": "GH",
  "Africa/Dakar": "SN",
  "Africa/Abidjan": "CI",
  "Asia/Gaza": "PS",
  "Asia/Hebron": "PS",
  "Asia/Jerusalem": "PS",
  "Asia/Tel_Aviv": "PS",
  "Asia/Amman": "JO",
  "Asia/Beirut": "LB",
  "Asia/Damascus": "SY",
  "Asia/Baghdad": "IQ",
  "Asia/Riyadh": "SA",
  "Asia/Kuwait": "KW",
  "Asia/Qatar": "QA",
  "Asia/Bahrain": "BH",
  "Asia/Dubai": "AE",
  "Asia/Muscat": "OM",
  "Asia/Aden": "YE",
  "Asia/Tehran": "IR",
  "Asia/Karachi": "PK",
  "Asia/Kolkata": "IN",
  "Asia/Calcutta": "IN",
  "Asia/Dhaka": "BD",
  "Asia/Jakarta": "ID",
  "Asia/Kuala_Lumpur": "MY",
  "Asia/Singapore": "SG",
  "Asia/Manila": "PH",
  "Asia/Bangkok": "TH",
  "Asia/Ho_Chi_Minh": "VN",
  "Asia/Shanghai": "CN",
  "Asia/Hong_Kong": "HK",
  "Asia/Taipei": "TW",
  "Asia/Tokyo": "JP",
  "Asia/Seoul": "KR",
  "Europe/Paris": "FR",
  "Europe/London": "GB",
  "Europe/Berlin": "DE",
  "Europe/Rome": "IT",
  "Europe/Madrid": "ES",
  "Europe/Malta": "MT",
  "Europe/Brussels": "BE",
  "Europe/Amsterdam": "NL",
  "Europe/Zurich": "CH",
  "Europe/Vienna": "AT",
  "Europe/Lisbon": "PT",
  "Europe/Dublin": "IE",
  "Europe/Stockholm": "SE",
  "Europe/Oslo": "NO",
  "Europe/Copenhagen": "DK",
  "Europe/Helsinki": "FI",
  "Europe/Warsaw": "PL",
  "Europe/Prague": "CZ",
  "Europe/Budapest": "HU",
  "Europe/Bucharest": "RO",
  "Europe/Athens": "GR",
  "Europe/Istanbul": "TR",
  "Europe/Moscow": "RU",
  "Europe/Kyiv": "UA",
  "Europe/Kiev": "UA",
  "America/New_York": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Los_Angeles": "US",
  "America/Phoenix": "US",
  "America/Anchorage": "US",
  "Pacific/Honolulu": "US",
  "America/Toronto": "CA",
  "America/Montreal": "CA",
  "America/Vancouver": "CA",
  "America/Edmonton": "CA",
  "America/Mexico_City": "MX",
  "America/Sao_Paulo": "BR",
  "America/Argentina/Buenos_Aires": "AR",
  "America/Bogota": "CO",
  "America/Santiago": "CL",
  "America/Lima": "PE",
  "Australia/Sydney": "AU",
  "Australia/Melbourne": "AU",
  "Australia/Perth": "AU",
  "Pacific/Auckland": "NZ",
};

export function countryFromTimeZone(tz?: string | null): string | null {
  if (!tz) return null;
  const clean = String(tz).trim();
  return normalizeCountryCode(TZ_TO_COUNTRY[clean] || null);
}

export function isPublicIp(rawIp?: string | null): boolean {
  if (!rawIp) return false;
  const ip = String(rawIp).trim().replace(/^::ffff:/i, "");
  if (!ip || ip === "::1" || ip === "localhost") return false;
  if (/^127\./.test(ip) || /^10\./.test(ip) || /^192\.168\./.test(ip) || /^169\.254\./.test(ip) || /^0\./.test(ip)) {
    return false;
  }
  const m172 = /^172\.(\d+)\./.exec(ip);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return false;
  const m100 = /^100\.(\d+)\./.exec(ip);
  if (m100 && Number(m100[1]) >= 64 && Number(m100[1]) <= 127) return false;
  if (/^(fe80|fc|fd)/i.test(ip)) return false;
  return /^[0-9a-fA-F:.]+$/.test(ip);
}

export type CountryBreakdownRow = {
  countryCode: string;
  country: string;
  visitors: number;
  views: number;
};

/** Normalize and aggregate raw country rows so IL/Israel merges into PS/Palestine. */
export function aggregateCountryRows(
  rows: Array<{ countryCode?: string | null; country?: string | null; visitors?: number; views?: number }>,
): CountryBreakdownRow[] {
  const byCode = new Map<string, CountryBreakdownRow>();
  for (const row of rows || []) {
    const code = normalizeCountryCode(row.countryCode) || normalizeCountryCode(row.country);
    if (!code) continue;
    const visitors = Math.max(0, Number(row.visitors || 0));
    const views = Math.max(0, Number(row.views || 0));
    const existing = byCode.get(code);
    if (existing) {
      existing.visitors += visitors;
      existing.views += views;
    } else {
      byCode.set(code, {
        countryCode: code,
        country: normalizeCountryLabel(row.country, code),
        visitors,
        views,
      });
    }
  }
  return Array.from(byCode.values()).sort(
    (a, b) => b.visitors - a.visitors || b.views - a.views || a.country.localeCompare(b.country),
  );
}
