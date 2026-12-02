import {
  COUNTRY_NAMES_EN,
  aggregateCountryRows,
  countryCodesForFilter,
  countryFromTimeZone,
  extractCountryFromHeaders,
  isPublicIp,
  normalizeCountryCode,
  normalizeCountryLabel,
} from "./analytics-country";

describe("analytics-country", () => {
  it("contains Palestine (PS) and excludes Israel (IL) from canonical catalog", () => {
    expect(COUNTRY_NAMES_EN.PS).toBe("Palestine");
    expect(COUNTRY_NAMES_EN.IL).toBeUndefined();
    expect(Object.values(COUNTRY_NAMES_EN).some((name) => /israel/i.test(name))).toBe(false);
    expect(Object.keys(COUNTRY_NAMES_EN).length).toBeGreaterThanOrEqual(190);
  });

  it("normalizes IL and Israel aliases to PS / Palestine", () => {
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

  it("maps timezones and detects public vs private IPs", () => {
    expect(countryFromTimeZone("Africa/Tunis")).toBe("TN");
    expect(countryFromTimeZone("Africa/Cairo")).toBe("EG");
    expect(countryFromTimeZone("Asia/Gaza")).toBe("PS");
    expect(countryFromTimeZone("Asia/Jerusalem")).toBe("PS");
    expect(isPublicIp("127.0.0.1")).toBe(false);
    expect(isPublicIp("192.168.1.5")).toBe(false);
    expect(isPublicIp("10.0.0.1")).toBe(false);
    expect(isPublicIp("41.226.11.24")).toBe(true);
  });
});
