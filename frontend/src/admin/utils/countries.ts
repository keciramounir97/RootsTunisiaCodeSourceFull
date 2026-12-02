/**
 * Complete world country catalog (ISO 3166-1 alpha-2) for Analytics filtering.
 * Includes Palestine (PS) and strictly excludes Israel (IL); any incoming IL/Israel
 * value from external telemetry is normalized into PS / Palestine.
 * Supports Maghreb regional filtering (TN, DZ, MA, LY, MR).
 */

export interface CountryOption {
  code: string;
  nameEn: string;
}

export interface MergedCountryTraffic {
  countryCode: string;
  country: string;
  visitors: number;
  views: number;
  gaActiveUsers: number;
}

export interface RankedCountryOption {
  code: string;
  nameEn: string;
  label: string;
  visitors: number;
  views: number;
}

export const MAGHREB_COUNTRY_CODES = ["TN", "DZ", "MA", "LY", "MR"] as const;
export const MAGHREB_FILTER_CODE = "MAGHREB";

const MAGHREB_SET = new Set<string>(MAGHREB_COUNTRY_CODES);

const RAW_COUNTRY_MAP: Record<string, string> = {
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

export const ALL_COUNTRIES: readonly CountryOption[] = Object.entries(RAW_COUNTRY_MAP)
  .map(([code, nameEn]) => ({ code, nameEn }))
  .sort((a, b) => a.nameEn.localeCompare(b.nameEn, "en"));

const NAME_LOOKUP = new Map<string, string>();
for (const c of ALL_COUNTRIES) {
  NAME_LOOKUP.set(c.nameEn.toLowerCase(), c.code);
}
const ALIASES: Record<string, string> = {
  israel: "PS",
  palestine: "PS",
  "state of palestine": "PS",
  "palestinian territory": "PS",
  "palestinian territories": "PS",
  "occupied palestinian territory": "PS",
  uk: "GB",
  usa: "US",
  "united states of america": "US",
  "czech republic": "CZ",
  "ivory coast": "CI",
  "cote d'ivoire": "CI",
  turkiye: "TR",
  "türkiye": "TR",
  uae: "AE",
  tunisie: "TN",
  egypte: "EG",
  égypte: "EG",
  algérie: "DZ",
  algerie: "DZ",
  maroc: "MA",
  libye: "LY",
  mauritanie: "MR",
};
for (const [k, v] of Object.entries(ALIASES)) {
  NAME_LOOKUP.set(k, v);
}

const PALESTINE_LABEL: Record<string, string> = {
  ar: "فلسطين",
  en: "Palestine",
  fr: "Palestine",
  es: "Palestina",
  it: "Palestina",
  mt: "Palestina",
};

const displayNamesCache = new Map<string, Intl.DisplayNames | null>();

function getRegionDisplayNames(locale: string): Intl.DisplayNames | null {
  const cleanLocale = String(locale || "en").trim() || "en";
  if (displayNamesCache.has(cleanLocale)) {
    return displayNamesCache.get(cleanLocale) || null;
  }
  try {
    if (typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function") {
      const dn = new Intl.DisplayNames([cleanLocale], { type: "region" });
      displayNamesCache.set(cleanLocale, dn);
      return dn;
    }
  } catch {
    // Fallback to English names if Intl.DisplayNames is unavailable
  }
  displayNamesCache.set(cleanLocale, null);
  return null;
}

export function isMaghrebCountry(code?: string | null): boolean {
  const norm = normalizeCountryCode(code);
  return Boolean(norm && MAGHREB_SET.has(norm));
}

export function normalizeCountryCode(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed === "(not set)" || trimmed === "—") return null;
  const upper = trimmed.toUpperCase();
  if (/^[A-Z]{2}$/.test(upper)) {
    if (upper === "IL") return "PS";
    return RAW_COUNTRY_MAP[upper] ? upper : null;
  }
  const lower = trimmed.toLowerCase();
  if (lower.includes("israel") || lower.includes("palestin")) return "PS";
  return NAME_LOOKUP.get(lower) || null;
}

export function getCountryDisplayName(
  codeOrName?: string | null,
  locale = "en",
  fallbackName?: string,
): string {
  const code = normalizeCountryCode(codeOrName) || normalizeCountryCode(fallbackName);
  const baseLocale = String(locale || "en").toLowerCase().split("-")[0];
  if (code === "PS") {
    return PALESTINE_LABEL[baseLocale] || "Palestine";
  }
  if (code) {
    const dn = getRegionDisplayNames(locale);
    if (dn) {
      try {
        const localized = dn.of(code);
        if (localized && localized !== code) return localized;
      } catch {
        // Fallback below
      }
    }
    return RAW_COUNTRY_MAP[code] || fallbackName || code;
  }
  const clean = String(fallbackName || codeOrName || "").trim();
  if (/israel|palestin/i.test(clean)) {
    return PALESTINE_LABEL[baseLocale] || "Palestine";
  }
  return clean || "—";
}

export function mergeCountryTraffic(
  firstParty: Array<{ countryCode?: string; country?: string; visitors?: number; views?: number }> = [],
  gaRealtime: Array<{ countryCode?: string; country?: string; activeUsers?: number; views?: number }> = [],
  locale = "en",
): MergedCountryTraffic[] {
  const byCode = new Map<string, MergedCountryTraffic>();

  for (const row of firstParty || []) {
    const code = normalizeCountryCode(row.countryCode) || normalizeCountryCode(row.country);
    if (!code) continue;
    const visitors = Math.max(0, Number(row.visitors ?? row.views ?? 0));
    const views = Math.max(0, Number(row.views ?? 0));
    const existing = byCode.get(code);
    if (existing) {
      existing.visitors += visitors;
      existing.views += views;
    } else {
      byCode.set(code, {
        countryCode: code,
        country: getCountryDisplayName(code, locale, row.country),
        visitors,
        views,
        gaActiveUsers: 0,
      });
    }
  }

  for (const row of gaRealtime || []) {
    const code = normalizeCountryCode(row.countryCode) || normalizeCountryCode(row.country);
    if (!code) continue;
    const active = Math.max(0, Number(row.activeUsers ?? 0));
    const gaViews = Math.max(0, Number(row.views ?? 0));
    const existing = byCode.get(code);
    if (existing) {
      existing.gaActiveUsers += active;
      existing.visitors = Math.max(existing.visitors, existing.gaActiveUsers);
      existing.views = Math.max(existing.views, gaViews);
    } else {
      byCode.set(code, {
        countryCode: code,
        country: getCountryDisplayName(code, locale, row.country),
        visitors: active,
        views: gaViews,
        gaActiveUsers: active,
      });
    }
  }

  return Array.from(byCode.values()).sort(
    (a, b) =>
      b.visitors - a.visitors ||
      b.gaActiveUsers - a.gaActiveUsers ||
      b.views - a.views ||
      a.country.localeCompare(b.country, locale),
  );
}

/**
 * Rank ALL countries strictly by visitor count descending (highest -> least > 0),
 * followed by all 0-visitor countries sorted alphabetically in the active locale.
 */
export function buildRankedCountryOptions(
  activeCountries: MergedCountryTraffic[],
  locale = "en",
): {
  activeOptions: RankedCountryOption[];
  zeroOptions: RankedCountryOption[];
  allOrdered: RankedCountryOption[];
} {
  const trafficByCode = new Map<string, MergedCountryTraffic>();
  for (const row of activeCountries || []) {
    const code = normalizeCountryCode(row.countryCode);
    if (code) trafficByCode.set(code, row);
  }

  const activeOptions: RankedCountryOption[] = [];
  const zeroOptions: RankedCountryOption[] = [];

  for (const c of ALL_COUNTRIES) {
    const stats = trafficByCode.get(c.code);
    const visitors = stats ? Math.max(0, stats.visitors) : 0;
    const views = stats ? Math.max(0, stats.views) : 0;
    const item: RankedCountryOption = {
      code: c.code,
      nameEn: c.nameEn,
      label: getCountryDisplayName(c.code, locale, c.nameEn),
      visitors,
      views,
    };
    if (visitors > 0) {
      activeOptions.push(item);
    } else {
      zeroOptions.push(item);
    }
  }

  activeOptions.sort(
    (a, b) =>
      b.visitors - a.visitors ||
      b.views - a.views ||
      a.label.localeCompare(b.label, locale),
  );
  zeroOptions.sort((a, b) => a.label.localeCompare(b.label, locale));

  return {
    activeOptions,
    zeroOptions,
    allOrdered: [...activeOptions, ...zeroOptions],
  };
}
