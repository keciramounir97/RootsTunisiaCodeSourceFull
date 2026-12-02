import {
  COUNTRY_NAMES_EN,
  MAGHREB_CODES,
  MAGHREB_FILTER_CODE,
  aggregateCountryRows,
  countryCodesForFilter,
  countryFromAcceptLanguage,
  countryFromTimeZone,
  extractClientIp,
  extractCountryFromHeaders,
  isPublicIp,
  lookupCountryOffline,
  normalizeCountryCode,
  normalizeCountryFilter,
  normalizeCountryLabel,
} from "./analytics-country";

describe("analytics-country", () => {
  it("contains Palestine (PS) and excludes Israel (IL) from canonical catalog", () => {
    expect(COUNTRY_NAMES_EN.PS).toBe("Palestine");
    expect(COUNTRY_NAMES_EN.IL).toBeUndefined();
    expect(Object.values(COUNTRY_NAMES_EN).some((name) => /israel/i.test(name))).toBe(false);
    expect(Object.keys(COUNTRY_NAMES_EN).length).toBeGreaterThanOrEqual(190);
  });

  it("normalizes IL/Israel to PS/Palestine and supports MAGHREB regional filter", () => {
    expect(normalizeCountryCode("IL")).toBe("PS");
    expect(normalizeCountryCode("il")).toBe("PS");
    expect(normalizeCountryCode("Israel")).toBe("PS");
    expect(normalizeCountryCode("Palestine")).toBe("PS");
    expect(normalizeCountryCode("Palestinian Territories")).toBe("PS");
    expect(normalizeCountryLabel("Israel", "IL")).toBe("Palestine");
    expect(normalizeCountryLabel("Palestinian Territory", "PS")).toBe("Palestine");
    expect(countryCodesForFilter("PS")).toEqual(["PS", "IL"]);
    expect(countryCodesForFilter("TN")).toEqual(["TN"]);
    expect(countryCodesForFilter("EG")).toEqual(["EG"]);
    expect(normalizeCountryFilter("maghreb")).toBe(MAGHREB_FILTER_CODE);
    expect(countryCodesForFilter("MAGHREB")).toEqual([...MAGHREB_CODES]);
    expect(MAGHREB_CODES).toEqual(["TN", "DZ", "MA", "LY", "MR"]);
  });

  it("merges IL/Israel rows into PS/Palestine during aggregation", () => {
    const merged = aggregateCountryRows([
      { countryCode: "PS", country: "Palestine", visitors: 5, views: 12 },
      { countryCode: "IL", country: "Israel", visitors: 3, views: 7 },
      { countryCode: "TN", country: "Tunisia", visitors: 10, views: 30 },
      { countryCode: "EG", country: "Egypt", visitors: 9, views: 21 },
    ]);
    expect(merged).toEqual([
      { countryCode: "TN", country: "Tunisia", visitors: 10, views: 30 },
      { countryCode: "EG", country: "Egypt", visitors: 9, views: 21 },
      { countryCode: "PS", country: "Palestine", visitors: 8, views: 19 },
    ]);
  });

  it("extracts country from CDN/proxy headers and normalizes IL to PS", () => {
    expect(extractCountryFromHeaders({ "cf-ipcountry": "TN" })).toBe("TN");
    expect(extractCountryFromHeaders({ "x-vercel-ip-country": "EG" })).toBe("EG");
    expect(extractCountryFromHeaders({ "cf-ipcountry": "IL" })).toBe("PS");
    expect(extractCountryFromHeaders({ "cf-ipcountry": "XX" })).toBeNull();
  });

  it("extracts the real public client IP across multi-hop proxies and resolves offline GeoIP", () => {
    expect(
      extractClientIp(
        {
          "x-forwarded-for": "10.0.1.5, 41.226.11.24, 172.18.0.2",
          "x-real-ip": "10.0.1.5",
        },
        "::ffff:127.0.0.1",
      ),
    ).toBe("41.226.11.24");
    expect(
      extractClientIp({
        "cf-connecting-ip": "41.32.10.5",
        "x-forwarded-for": "10.0.0.1",
      }),
    ).toBe("41.32.10.5");

    // Offline MaxMind GeoIP lookup resolves Maghreb, Egypt, and Europe instantly without network calls
    expect(lookupCountryOffline("41.226.11.24")).toBe("TN");
    expect(lookupCountryOffline("41.100.10.1")).toBe("DZ");
    expect(lookupCountryOffline("196.200.128.1")).toBe("MA");
    expect(lookupCountryOffline("41.208.64.1")).toBe("LY");
    expect(lookupCountryOffline("41.32.10.5")).toBe("EG");
    expect(lookupCountryOffline("127.0.0.1")).toBeNull();
  });

  it("maps timezones, Accept-Language region hints, and detects public vs private IPs", () => {
    expect(countryFromTimeZone("Africa/Tunis")).toBe("TN");
    expect(countryFromTimeZone("Africa/Algiers")).toBe("DZ");
    expect(countryFromTimeZone("Africa/Casablanca")).toBe("MA");
    expect(countryFromTimeZone("Africa/Tripoli")).toBe("LY");
    expect(countryFromTimeZone("Africa/Nouakchott")).toBe("MR");
    expect(countryFromTimeZone("Africa/Cairo")).toBe("EG");
    expect(countryFromTimeZone("Asia/Gaza")).toBe("PS");
    expect(countryFromTimeZone("Asia/Jerusalem")).toBe("PS");
    expect(countryFromAcceptLanguage("fr-TN,fr;q=0.9,en-US;q=0.8")).toBe("TN");
    expect(countryFromAcceptLanguage("ar-EG,ar;q=0.9")).toBe("EG");
    expect(countryFromAcceptLanguage("he-IL,en;q=0.8")).toBe("PS");
    expect(countryFromAcceptLanguage("fr,en;q=0.8")).toBeNull();
    expect(isPublicIp("127.0.0.1")).toBe(false);
    expect(isPublicIp("192.168.1.5")).toBe(false);
    expect(isPublicIp("10.0.0.1")).toBe(false);
    expect(isPublicIp("41.226.11.24")).toBe(true);
  });
});
