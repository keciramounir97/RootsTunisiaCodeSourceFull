/**
 * Country normalization, offline GeoIP, proxy-aware client IP extraction,
 * header/timezone/Accept-Language fallback, Maghreb regional filter, and Palestine mapping
 * for first-party and Google Analytics reporting.
 *
 * All ISO-3166-1 alpha-2 codes are supported; IL / Israel is normalized to PS / Palestine.
 */

const INVALID_CODES = new Set(["XX", "ZZ", "T1", "A1", "A2", "O1", "EU", "AP", ""]);

export const MAGHREB_CODES = ["TN", "DZ", "MA", "LY", "MR"] as const;
export const MAGHREB_FILTER_CODE = "MAGHREB";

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
  eswatini: "SZ",
  swaziland: "SZ",
  uae: "AE",
  tunisie: "TN",
  egypte: "EG",
  égypte: "EG",
  algérie: "DZ",
  algerie: "DZ",
  maroc: "MA",
  libye: "LY",
  mauritanie: "MR",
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

/** Normalize a country or regional filter value (supports "MAGHREB" or any ISO-2 country). */
export function normalizeCountryFilter(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  if (trimmed.toUpperCase() === MAGHREB_FILTER_CODE) return MAGHREB_FILTER_CODE;
  return normalizeCountryCode(trimmed);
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

/** DB & GA4 filter codes corresponding to a normalized country or regional filter selection. */
export function countryCodesForFilter(raw?: string | null): string[] {
  const filter = normalizeCountryFilter(raw);
  if (!filter) return [];
  if (filter === MAGHREB_FILTER_CODE) return [...MAGHREB_CODES];
  if (filter === "PS") return ["PS", "IL"];
  return [filter];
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

export function cleanIpCandidate(raw?: string | null): string | null {
  if (!raw) return null;
  let s = String(raw).trim().replace(/^for=/i, "").replace(/^"+|"+$/g, "");
  if (!s || s.toLowerCase() === "unknown") return null;
  if (s.startsWith("[")) {
    const end = s.indexOf("]");
    if (end > 1) s = s.slice(1, end);
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(s)) {
    s = s.split(":")[0];
  }
  s = s.replace(/^::ffff:/i, "").trim();
  return s || null;
}

function getHeaderString(headers: Record<string, unknown> | null | undefined, key: string): string {
  if (!headers || typeof headers !== "object") return "";
  const val = headers[key] ?? headers[key.toLowerCase()] ?? headers[key.toUpperCase()];
  if (Array.isArray(val)) return val.map((v) => String(v || "")).join(",");
  return typeof val === "string" ? val : "";
}

/**
 * Extract the real public client IP across Cloudflare, Traefik, EasyPanel, Nginx, and standard proxies.
 * Prefers the first valid PUBLIC IP so internal Docker/proxy hops (10.x, 172.16-31.x, 192.168.x) never mask visitors.
 */
export function extractClientIp(
  headers?: Record<string, unknown> | null,
  reqIp?: string | null,
  remoteAddress?: string | null,
): string {
  const candidates: string[] = [];

  for (const singleKey of [
    "cf-connecting-ip",
    "true-client-ip",
    "fastly-client-ip",
    "x-client-ip",
    "x-cluster-client-ip",
  ]) {
    const cleaned = cleanIpCandidate(getHeaderString(headers, singleKey));
    if (cleaned) candidates.push(cleaned);
  }

  const xff = getHeaderString(headers, "x-forwarded-for");
  if (xff) {
    for (const part of xff.split(",")) {
      const cleaned = cleanIpCandidate(part);
      if (cleaned) candidates.push(cleaned);
    }
  }

  const forwarded = getHeaderString(headers, "forwarded");
  if (forwarded) {
    const matches = forwarded.match(/for=(?:"?\[?[0-9a-fA-F:.]+\]?(?::\d+)?"?)/gi) || [];
    for (const m of matches) {
      const cleaned = cleanIpCandidate(m);
      if (cleaned) candidates.push(cleaned);
    }
  }

  const xRealIp = cleanIpCandidate(getHeaderString(headers, "x-real-ip"));
  if (xRealIp) candidates.push(xRealIp);

  const fallbackReqIp = cleanIpCandidate(reqIp);
  if (fallbackReqIp) candidates.push(fallbackReqIp);

  const fallbackRemote = cleanIpCandidate(remoteAddress);
  if (fallbackRemote) candidates.push(fallbackRemote);

  for (const ip of candidates) {
    if (isPublicIp(ip)) return ip;
  }
  return candidates[0] || "";
}

let offlineGeoLoaded = false;
let offlineGeoLookup: ((ip: string) => { country?: string } | null) | null = null;

/** Fast (<0.05ms), zero-network offline MaxMind country lookup via geoip-country. */
export function lookupCountryOffline(rawIp?: string | null): string | null {
  const ip = cleanIpCandidate(rawIp);
  if (!ip || !isPublicIp(ip)) return null;

  if (!offlineGeoLoaded) {
    offlineGeoLoaded = true;
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const mod = require("geoip-country");
      if (mod && typeof mod.lookup === "function") {
        offlineGeoLookup = mod.lookup;
      }
    } catch {
      offlineGeoLookup = null;
    }
  }

  if (!offlineGeoLookup) return null;
  try {
    const hit = offlineGeoLookup(ip);
    return normalizeCountryCode(hit?.country);
  } catch {
    return null;
  }
}

const TZ_TO_COUNTRY: Record<string, string> = {
  // Maghreb & North Africa
  "Africa/Tunis": "TN",
  "Africa/Algiers": "DZ",
  "Africa/Casablanca": "MA",
  "Africa/El_Aaiun": "MA",
  "Africa/Tripoli": "LY",
  Libya: "LY",
  "Africa/Nouakchott": "MR",
  "Africa/Cairo": "EG",
  Egypt: "EG",
  "Africa/Khartoum": "SD",
  "Africa/Juba": "SS",
  "Africa/Ceuta": "ES",
  // Sub-Saharan Africa
  "Africa/Johannesburg": "ZA",
  "Africa/Lagos": "NG",
  "Africa/Nairobi": "KE",
  "Africa/Addis_Ababa": "ET",
  "Africa/Accra": "GH",
  "Africa/Dakar": "SN",
  "Africa/Abidjan": "CI",
  "Africa/Douala": "CM",
  "Africa/Kinshasa": "CD",
  "Africa/Lubumbashi": "CD",
  "Africa/Brazzaville": "CG",
  "Africa/Bamako": "ML",
  "Africa/Niamey": "NE",
  "Africa/Ouagadougou": "BF",
  "Africa/Conakry": "GN",
  "Africa/Freetown": "SL",
  "Africa/Monrovia": "LR",
  "Africa/Lome": "TG",
  "Africa/Porto-Novo": "BJ",
  "Africa/Ndjamena": "TD",
  "Africa/Bangui": "CF",
  "Africa/Libreville": "GA",
  "Africa/Malabo": "GQ",
  "Africa/Luanda": "AO",
  "Africa/Maputo": "MZ",
  "Africa/Harare": "ZW",
  "Africa/Lusaka": "ZM",
  "Africa/Gaborone": "BW",
  "Africa/Windhoek": "NA",
  "Africa/Kampala": "UG",
  "Africa/Dar_es_Salaam": "TZ",
  "Africa/Kigali": "RW",
  "Africa/Bujumbura": "BI",
  "Africa/Mogadishu": "SO",
  "Africa/Djibouti": "DJ",
  "Africa/Asmara": "ER",
  "Africa/Asmera": "ER",
  "Africa/Antananarivo": "MG",
  "Indian/Mauritius": "MU",
  "Atlantic/Cape_Verde": "CV",
  // Levant & Middle East
  "Asia/Gaza": "PS",
  "Asia/Hebron": "PS",
  "Asia/Jerusalem": "PS",
  "Asia/Tel_Aviv": "PS",
  Israel: "PS",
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
  Iran: "IR",
  "Asia/Nicosia": "CY",
  "Europe/Nicosia": "CY",
  // Asia & Oceania
  "Asia/Karachi": "PK",
  "Asia/Kabul": "AF",
  "Asia/Kolkata": "IN",
  "Asia/Calcutta": "IN",
  "Asia/Colombo": "LK",
  "Asia/Kathmandu": "NP",
  "Asia/Dhaka": "BD",
  "Asia/Yangon": "MM",
  "Asia/Jakarta": "ID",
  "Asia/Makassar": "ID",
  "Asia/Jayapura": "ID",
  "Asia/Kuala_Lumpur": "MY",
  "Asia/Singapore": "SG",
  Singapore: "SG",
  "Asia/Manila": "PH",
  "Asia/Bangkok": "TH",
  "Asia/Ho_Chi_Minh": "VN",
  "Asia/Saigon": "VN",
  "Asia/Phnom_Penh": "KH",
  "Asia/Vientiane": "LA",
  "Asia/Brunei": "BN",
  "Asia/Shanghai": "CN",
  "Asia/Chongqing": "CN",
  "Asia/Urumqi": "CN",
  "Asia/Hong_Kong": "HK",
  Hongkong: "HK",
  "Asia/Macau": "MO",
  "Asia/Taipei": "TW",
  "Asia/Tokyo": "JP",
  Japan: "JP",
  "Asia/Seoul": "KR",
  "Asia/Pyongyang": "KP",
  "Asia/Ulaanbaatar": "MN",
  "Asia/Tbilisi": "GE",
  "Asia/Yerevan": "AM",
  "Asia/Baku": "AZ",
  "Asia/Tashkent": "UZ",
  "Asia/Almaty": "KZ",
  "Asia/Bishkek": "KG",
  "Asia/Dushanbe": "TJ",
  "Asia/Ashgabat": "TM",
  "Asia/Dili": "TL",
  // Europe
  "Europe/Paris": "FR",
  "Europe/London": "GB",
  GB: "GB",
  "GB-Eire": "GB",
  "Europe/Berlin": "DE",
  "Europe/Rome": "IT",
  "Europe/Madrid": "ES",
  "Atlantic/Canary": "ES",
  "Europe/Malta": "MT",
  "Europe/Brussels": "BE",
  "Europe/Amsterdam": "NL",
  "Europe/Luxembourg": "LU",
  "Europe/Zurich": "CH",
  "Europe/Vienna": "AT",
  "Europe/Lisbon": "PT",
  Portugal: "PT",
  "Europe/Dublin": "IE",
  Eire: "IE",
  "Europe/Stockholm": "SE",
  "Europe/Oslo": "NO",
  "Europe/Copenhagen": "DK",
  "Europe/Helsinki": "FI",
  "Atlantic/Reykjavik": "IS",
  Iceland: "IS",
  "Europe/Warsaw": "PL",
  Poland: "PL",
  "Europe/Prague": "CZ",
  "Europe/Bratislava": "SK",
  "Europe/Budapest": "HU",
  "Europe/Bucharest": "RO",
  "Europe/Sofia": "BG",
  "Europe/Athens": "GR",
  "Europe/Istanbul": "TR",
  "Asia/Istanbul": "TR",
  Turkey: "TR",
  "Europe/Moscow": "RU",
  "Europe/Samara": "RU",
  "Asia/Yekaterinburg": "RU",
  "Asia/Novosibirsk": "RU",
  "Asia/Vladivostok": "RU",
  "Europe/Kyiv": "UA",
  "Europe/Kiev": "UA",
  "Europe/Minsk": "BY",
  "Europe/Chisinau": "MD",
  "Europe/Belgrade": "RS",
  "Europe/Zagreb": "HR",
  "Europe/Ljubljana": "SI",
  "Europe/Sarajevo": "BA",
  "Europe/Skopje": "MK",
  "Europe/Podgorica": "ME",
  "Europe/Tirane": "AL",
  "Europe/Tallinn": "EE",
  "Europe/Riga": "LV",
  "Europe/Vilnius": "LT",
  "Europe/Monaco": "MC",
  "Europe/Andorra": "AD",
  "Europe/San_Marino": "SM",
  "Europe/Vatican": "VA",
  // Americas
  "America/New_York": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Los_Angeles": "US",
  "America/Phoenix": "US",
  "America/Anchorage": "US",
  "America/Detroit": "US",
  "America/Boise": "US",
  "America/Indianapolis": "US",
  "America/Indiana/Indianapolis": "US",
  "Pacific/Honolulu": "US",
  "US/Eastern": "US",
  "US/Central": "US",
  "US/Mountain": "US",
  "US/Pacific": "US",
  "America/Toronto": "CA",
  "America/Montreal": "CA",
  "America/Vancouver": "CA",
  "America/Edmonton": "CA",
  "America/Winnipeg": "CA",
  "America/Halifax": "CA",
  "America/St_Johns": "CA",
  "Canada/Eastern": "CA",
  "Canada/Central": "CA",
  "Canada/Pacific": "CA",
  "America/Mexico_City": "MX",
  "America/Cancun": "MX",
  "America/Monterrey": "MX",
  "America/Tijuana": "MX",
  "America/Sao_Paulo": "BR",
  "America/Fortaleza": "BR",
  "America/Recife": "BR",
  "America/Manaus": "BR",
  "America/Argentina/Buenos_Aires": "AR",
  "America/Buenos_Aires": "AR",
  "America/Bogota": "CO",
  "America/Santiago": "CL",
  "America/Lima": "PE",
  "America/Caracas": "VE",
  "America/Guayaquil": "EC",
  "America/La_Paz": "BO",
  "America/Asuncion": "PY",
  "America/Montevideo": "UY",
  "America/Panama": "PA",
  "America/Costa_Rica": "CR",
  "America/Guatemala": "GT",
  "America/Havana": "CU",
  "America/Santo_Domingo": "DO",
  "America/Puerto_Rico": "PR",
  "America/Jamaica": "JM",
  "America/Port-au-Prince": "HT",
  "America/El_Salvador": "SV",
  "America/Tegucigalpa": "HN",
  "America/Managua": "NI",
  // Oceania
  "Australia/Sydney": "AU",
  "Australia/Melbourne": "AU",
  "Australia/Brisbane": "AU",
  "Australia/Perth": "AU",
  "Australia/Adelaide": "AU",
  "Pacific/Auckland": "NZ",
  "Pacific/Fiji": "FJ",
};

export function countryFromTimeZone(tz?: string | null): string | null {
  if (!tz) return null;
  const clean = String(tz).trim();
  return normalizeCountryCode(TZ_TO_COUNTRY[clean] || null);
}

/** Last-resort fallback: extract explicit region subtag (e.g. fr-TN, ar-DZ, ar-MA, ar-EG, ar-PS) from Accept-Language. */
export function countryFromAcceptLanguage(header?: string | null): string | null {
  if (!header) return null;
  const entries = String(header)
    .split(",")
    .map((part) => {
      const [tagPart, ...params] = part.trim().split(";");
      const qParam = params.find((p) => p.trim().startsWith("q="));
      const q = qParam ? Number(qParam.trim().slice(2)) : 1;
      return { tag: (tagPart || "").trim(), q: Number.isFinite(q) ? q : 0 };
    })
    .filter((e) => e.tag)
    .sort((a, b) => b.q - a.q);

  for (const { tag } of entries) {
    const match = /^[a-z]{2,3}[-_](?:[A-Za-z]{4}[-_])?([A-Za-z]{2})(?:$|[-_])/.exec(tag);
    if (!match) continue;
    const code = normalizeCountryCode(match[1]);
    if (code) return code;
  }
  return null;
}

export function isPublicIp(rawIp?: string | null): boolean {
  const ip = cleanIpCandidate(rawIp);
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
