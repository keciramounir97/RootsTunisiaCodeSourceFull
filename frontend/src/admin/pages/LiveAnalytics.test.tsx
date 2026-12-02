import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import LiveAnalytics, { readLivePayload } from "./LiveAnalytics";
import { TranslationProvider } from "../../context/TranslationContext";
import { ThemeProvider } from "../../context/ThemeContext";
import { SUPPORTED_LOCALES, ensureLocaleLoaded } from "../../utils/translations";
import {
  ALL_COUNTRIES,
  MAGHREB_COUNTRY_CODES,
  buildRankedCountryOptions,
  mergeCountryTraffic,
  normalizeCountryCode,
} from "../utils/countries";

const mockGet = vi.fn();

vi.mock("../../api/client", () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
  },
}));

function ymd(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function renderPage(withTheme = false) {
  const content = (
    <MemoryRouter>
      <TranslationProvider>
        <LiveAnalytics />
      </TranslationProvider>
    </MemoryRouter>
  );
  return render(withTheme ? <ThemeProvider>{content}</ThemeProvider> : content);
}

describe("Google Analytics admin page", () => {
  beforeAll(async () => {
    await Promise.all(SUPPORTED_LOCALES.map((loc) => ensureLocaleLoaded(loc)));
  });

  beforeEach(() => {
    localStorage.setItem("locale", "fr");
    localStorage.setItem("theme", "dark");
    mockGet.mockReset();
    mockGet.mockResolvedValue({
      data: {
        live: {
          activeVisitors: 26,
          activeSessions: 19,
          pageviews: 64,
          topPages: [{ path: "/trees", views: 25 }],
          byLocale: [{ locale: "fr", views: 40 }, { locale: "en", views: 24 }],
          byCountry: [
            { countryCode: "DZ", country: "Algeria", visitors: 1, views: 3 },
            { countryCode: "TN", country: "Tunisia", visitors: 12, views: 30 },
            { countryCode: "PS", country: "Palestine", visitors: 2, views: 5 },
            { countryCode: "MA", country: "Morocco", visitors: 7, views: 16 },
            { countryCode: "EG", country: "Egypt", visitors: 4, views: 10 },
          ],
          recent: [{ path: "/trees", locale: "fr", country_code: "TN", created_at: "2026-11-27T10:00:00.000Z" }],
          series: [{ t: "2026-11-27 10:00", views: 64 }],
          seriesGranularity: "hour",
          source: "first_party",
          range: "day",
        },
        googleAnalytics: { configured: false, message: "service account missing" },
        config: {
          measurementId: "G-X750JBGTXR",
          propertyId: "566029672",
          dataApiConfigured: false,
          searchConsoleVerification: "google-site-verification-secret-token",
        },
      },
    });
  });

  it("names the page Google Analytics and loads the selected calendar day", async () => {
    renderPage();

    expect(screen.getAllByRole("heading", { name: "Google Analytics" }).length).toBeGreaterThan(0);
    const today = ymd(new Date());
    await waitFor(() => {
      expect(mockGet).toHaveBeenCalledWith(expect.stringContaining(`date=${today}`));
    });
    expect(String(mockGet.mock.calls[0][0])).toContain("range=day");
    expect(String(mockGet.mock.calls[0][0])).not.toContain("country=");
    expect(screen.queryByText("Non défini")).not.toBeInTheDocument();
    expect(screen.queryByText("G-X750JBGTXR")).not.toBeInTheDocument();
    expect(screen.queryByText("566029672")).not.toBeInTheDocument();
    expect(screen.queryByText("google-site-verification-secret-token")).not.toBeInTheDocument();
    expect(screen.queryByText("GOOGLE_SITE_VERIFICATION")).not.toBeInTheDocument();
    expect(screen.queryByText("GA_MEASUREMENT_ID")).not.toBeInTheDocument();
    expect(screen.queryByText("GA4_PROPERTY_ID")).not.toBeInTheDocument();
    expect(screen.queryByText("GA_SERVICE_ACCOUNT_JSON")).not.toBeInTheDocument();
    expect(screen.queryByText(/VITE_GOOGLE_SITE_VERIFICATION/)).not.toBeInTheDocument();
    expect(screen.queryByText("Le temps réel nécessite un compte de service")).not.toBeInTheDocument();
    expect(screen.queryByText("service account missing")).not.toBeInTheDocument();
    expect(screen.queryByText("Non configuré")).not.toBeInTheDocument();
    expect(screen.queryByText("Identifiant de mesure")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Google Analytics" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Search Console" })).not.toBeInTheDocument();

    expect(screen.getAllByText("26").some((el) => el.tagName === "STRONG")).toBe(true);
    expect(screen.getAllByText("19").some((el) => el.tagName === "STRONG")).toBe(true);
    expect(screen.getAllByText("64").some((el) => el.tagName === "STRONG")).toBe(true);
    expect(screen.getAllByText("Première partie").length).toBeGreaterThan(0);
    expect(screen.getByText("Trafic par langue")).toBeInTheDocument();

    const selected = screen.getByRole("gridcell", { selected: true });
    expect(selected.className).toContain("bg-[#e08a72]");

    const target = new Date();
    target.setDate(1);
    if (ymd(target) === today) target.setMonth(target.getMonth() - 1);
    if (target.getMonth() !== new Date().getMonth()) {
      fireEvent.click(screen.getByRole("button", { name: "Mois précédent" }));
    }
    const label = new Intl.DateTimeFormat("fr", { dateStyle: "full" }).format(target);
    fireEvent.click(screen.getByRole("gridcell", { name: label }));

    await waitFor(() => {
      expect(
        mockGet.mock.calls.some(
          (call) => String(call[0]).includes(`date=${ymd(target)}`) && String(call[0]).includes("range=day"),
        ),
      ).toBe(true);
    });

    fireEvent.click(screen.getByRole("button", { name: "Semaine" }));
    await waitFor(() => {
      expect(mockGet.mock.calls.some((call) => String(call[0]).includes("range=week"))).toBe(true);
    });

    fireEvent.click(screen.getByRole("button", { name: "Année" }));
    await waitFor(() => {
      expect(mockGet.mock.calls.some((call) => String(call[0]).includes("range=year"))).toBe(true);
    });
  });

  it("uses icons (zero emojis), offers fast Maghreb countries filter, and ranks dropdown highest->least->zero visitors", async () => {
    expect(ALL_COUNTRIES.length).toBeGreaterThanOrEqual(190);
    expect(ALL_COUNTRIES.some((c) => c.code === "PS")).toBe(true);
    expect(ALL_COUNTRIES.some((c) => c.code === "IL" || /israel/i.test(c.nameEn))).toBe(false);
    expect(normalizeCountryCode("IL")).toBe("PS");
    expect(normalizeCountryCode("Israel")).toBe("PS");
    expect(MAGHREB_COUNTRY_CODES).toEqual(["TN", "DZ", "MA", "LY", "MR"]);

    // Verify IL/Israel merges into PS and higher GA4 activeUsers is preserved via Math.max
    const merged = mergeCountryTraffic(
      [{ countryCode: "PS", country: "Palestine", visitors: 1, views: 2 }],
      [{ countryCode: "IL", country: "Israel", activeUsers: 5 }],
      "fr",
    );
    expect(merged).toHaveLength(1);
    expect(merged[0].countryCode).toBe("PS");
    expect(merged[0].visitors).toBe(5);

    const ranked = buildRankedCountryOptions(
      [
        { countryCode: "DZ", country: "Algérie", visitors: 1, views: 3, gaActiveUsers: 0 },
        { countryCode: "TN", country: "Tunisie", visitors: 12, views: 30, gaActiveUsers: 0 },
        { countryCode: "MA", country: "Maroc", visitors: 7, views: 16, gaActiveUsers: 0 },
      ],
      "fr",
    );
    expect(ranked.activeOptions.map((c) => c.code)).toEqual(["TN", "MA", "DZ"]);
    expect(ranked.zeroOptions.every((c) => c.visitors === 0)).toBe(true);

    renderPage(true);

    const countrySection = screen.getByRole("region", { name: "Filtrer par pays" });
    const calendarSection = screen.getByRole("region", { name: "Choisir une date" });
    expect(calendarSection.contains(countrySection)).toBe(false);
    expect(countrySection.contains(calendarSection)).toBe(false);

    await waitFor(() => {
      expect(within(countrySection).getByText("5 pays actifs")).toBeInTheDocument();
    });

    // Fast Maghreb filter includes Maghreb (All 5) + ALL 5 Maghreb countries (not only Algeria)
    const maghrebGroup = within(countrySection).getByRole("group", {
      name: "Filtre rapide — Pays du Maghreb",
    });
    expect(within(maghrebGroup).getByText("Maghreb (5 pays)")).toBeInTheDocument();
    for (const code of MAGHREB_COUNTRY_CODES) {
      expect(within(maghrebGroup).getByText(code)).toBeInTheDocument();
    }

    // Click Maghreb quick filter -> backend called with country=MAGHREB
    fireEvent.click(within(maghrebGroup).getByRole("button", { name: /Maghreb \(5 pays\)/i }));
    await waitFor(() => {
      expect(mockGet.mock.calls.some((call) => String(call[0]).includes("country=MAGHREB"))).toBe(true);
    });

    // Open the custom country combobox and verify strict highest->least->zero order
    const combobox = within(countrySection).getByRole("combobox", { name: "Sélectionner un pays" });
    fireEvent.click(combobox);

    const listbox = within(countrySection).getByRole("listbox", { name: "Sélectionner un pays" });
    const countryOptions = Array.from(listbox.querySelectorAll('[role="option"][data-visitors]'));
    expect(countryOptions.length).toBeGreaterThanOrEqual(190);

    // First 5 options MUST be active countries strictly descending by visitors: TN(12), MA(7), EG(4), PS(2), DZ(1)
    expect(countryOptions.slice(0, 5).map((el) => el.getAttribute("data-country-code"))).toEqual([
      "TN",
      "MA",
      "EG",
      "PS",
      "DZ",
    ]);
    expect(countryOptions.slice(0, 5).map((el) => Number(el.getAttribute("data-visitors")))).toEqual([
      12, 7, 4, 2, 1,
    ]);
    // All subsequent options must have 0 visitors
    expect(countryOptions.slice(5).every((el) => el.getAttribute("data-visitors") === "0")).toBe(true);
    // Palestine present, Israel absent
    expect(countryOptions.some((el) => el.getAttribute("data-country-code") === "PS")).toBe(true);
    expect(
      countryOptions.some(
        (el) => el.getAttribute("data-country-code") === "IL" || /isra[eë]l/i.test(el.textContent || ""),
      ),
    ).toBe(false);

    // Zero emojis (no globe emoji, no regional-indicator flag emojis) anywhere in DOM!
    expect(document.body.textContent || "").not.toMatch(/🌐|[\u{1F1E6}-\u{1F1FF}]/u);

    // Select Palestine from dropdown and confirm backend receives country=PS
    const psOption = countryOptions.find((el) => el.getAttribute("data-country-code") === "PS")!;
    fireEvent.click(psOption);
    await waitFor(() => {
      expect(mockGet.mock.calls.some((call) => String(call[0]).includes("country=PS"))).toBe(true);
    });
    expect(within(countrySection).getByText("Filtré par pays :")).toBeInTheDocument();

    // Clear filter and confirm country param is omitted again
    fireEvent.click(within(countrySection).getByRole("button", { name: "Afficher tous les pays" }));
    await waitFor(() => {
      const lastUrl = String(mockGet.mock.calls[mockGet.mock.calls.length - 1][0]);
      expect(lastUrl).not.toContain("country=");
    });

    // No raw translation keys leak into DOM
    expect(document.body.textContent).not.toMatch(/ga_country_|ga_countries_|ga_active_countries|ga_maghreb_|ga_region_/);
  });

  it("translates country & Maghreb filter cleanly in Arabic RTL with Palestine label and zero emojis", async () => {
    localStorage.setItem("locale", "ar");
    localStorage.setItem("theme", "light");
    renderPage(true);

    await waitFor(() => {
      expect(screen.getByRole("region", { name: "تصفية حسب البلد" })).toBeInTheDocument();
    });
    const region = screen.getByRole("region", { name: "تصفية حسب البلد" });
    expect(region.getAttribute("dir")).toBe("rtl");
    expect(within(region).getByText("تصفية سريعة — دول المغرب العربي")).toBeInTheDocument();
    expect(within(region).getByText("المغرب العربي (5 دول)")).toBeInTheDocument();
    expect(within(region).getAllByText(/فلسطين/).length).toBeGreaterThan(0);
    expect(document.body.textContent || "").not.toMatch(/🌐|[\u{1F1E6}-\u{1F1FF}]/u);
    expect(document.body.textContent).not.toMatch(/ga_country_|ga_countries_|ga_maghreb_|إسرائيل/);
  });

  it("shows first-party GA active users instead of Not configured", async () => {
    mockGet.mockResolvedValue({
      data: {
        live: {
          activeVisitors: 7,
          activeSessions: 2,
          pageviews: 11,
          topPages: [],
          byLocale: [],
          byCountry: [],
          recent: [],
          series: [],
          source: "first_party",
        },
        googleAnalytics: { configured: false },
        config: { measurementId: null, propertyId: null, dataApiConfigured: false, searchConsoleVerification: null },
      },
    });
    renderPage();
    await waitFor(() => {
      expect(screen.getAllByText("7").length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.queryByText("Non configuré")).not.toBeInTheDocument();
    expect(screen.queryByText("Non défini")).not.toBeInTheDocument();
    expect(screen.getAllByText("Première partie").length).toBeGreaterThan(0);
  });

  it("shows year totals when the API envelope is still wrapped", async () => {
    const wrapped = {
      statusCode: 200,
      message: "Success",
      data: {
        live: {
          activeVisitors: 131,
          activeSessions: 165,
          pageviews: 565,
          topPages: [{ path: "/", views: 565 }],
          byLocale: [{ locale: "ar", views: 200 }],
          byCountry: [{ countryCode: "EG", country: "Egypt", visitors: 80, views: 300 }],
          recent: [{ path: "/", country_code: "EG", created_at: "2026-11-27T10:00:00.000Z" }],
          series: [{ t: "2026-11", views: 565 }],
          seriesGranularity: "month",
          source: "first_party",
          range: "year",
        },
        googleAnalytics: { configured: false, message: "Add GA_SERVICE_ACCOUNT_JSON" },
        config: {
          measurementId: null,
          propertyId: null,
          dataApiConfigured: false,
          searchConsoleVerification: null,
        },
      },
      meta: null,
      timestamp: "2026-11-27T00:00:00.000Z",
    };
    expect(readLivePayload(wrapped).live?.activeVisitors).toBe(131);
    mockGet.mockResolvedValue({ data: wrapped });

    renderPage();
    await waitFor(() => {
      expect(screen.getAllByText("131").length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getByText("165")).toBeInTheDocument();
    expect(screen.getAllByText("565").length).toBeGreaterThan(0);
    expect(screen.getByText("ar")).toBeInTheDocument();
    expect(screen.getByText("200")).toBeInTheDocument();
    expect(screen.queryByText("Add GA_SERVICE_ACCOUNT_JSON")).not.toBeInTheDocument();
    expect(screen.queryByText("Non configuré")).not.toBeInTheDocument();
  });
});
