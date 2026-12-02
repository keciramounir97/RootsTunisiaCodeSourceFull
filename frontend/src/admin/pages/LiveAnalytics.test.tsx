import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import LiveAnalytics, { readLivePayload } from "./LiveAnalytics";
import { TranslationProvider } from "../../context/TranslationContext";
import { ThemeProvider } from "../../context/ThemeContext";
import { SUPPORTED_LOCALES, ensureLocaleLoaded } from "../../utils/translations";
import { ALL_COUNTRIES, mergeCountryTraffic, normalizeCountryCode } from "../utils/countries";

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
          activeVisitors: 4,
          activeSessions: 3,
          pageviews: 9,
          topPages: [{ path: "/trees", views: 9 }],
          byLocale: [{ locale: "fr", views: 6 }, { locale: "en", views: 3 }],
          byCountry: [
            { countryCode: "TN", country: "Tunisia", visitors: 2, views: 5 },
            { countryCode: "EG", country: "Egypt", visitors: 1, views: 2 },
            { countryCode: "PS", country: "Palestine", visitors: 1, views: 2 },
          ],
          recent: [],
          series: [{ t: "2026-11-27 10:00", views: 9 }],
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

    expect(screen.getAllByText("4").some((el) => el.tagName === "STRONG")).toBe(true);
    expect(screen.getAllByText("3").some((el) => el.tagName === "STRONG")).toBe(true);
    expect(screen.getAllByText("9").some((el) => el.tagName === "STRONG")).toBe(true);
    expect(screen.getAllByText("Première partie").length).toBeGreaterThan(0);
    expect(screen.getByText("Trafic par langue")).toBeInTheDocument();
    expect(screen.getByText("fr")).toBeInTheDocument();
    expect(screen.getAllByText("6").some((el) => el.tagName === "SPAN")).toBe(true);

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
      expect(mockGet.mock.calls.some((call) => String(call[0]).includes(`date=${ymd(target)}`) && String(call[0]).includes("range=day"))).toBe(true);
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

  it("renders a separate country filter with all countries, Palestine instead of Israel, and filters analytics by country", async () => {
    expect(ALL_COUNTRIES.length).toBeGreaterThanOrEqual(190);
    expect(ALL_COUNTRIES.some((c) => c.code === "PS")).toBe(true);
    expect(ALL_COUNTRIES.some((c) => c.code === "IL" || /israel/i.test(c.nameEn))).toBe(false);
    expect(normalizeCountryCode("IL")).toBe("PS");
    expect(normalizeCountryCode("Israel")).toBe("PS");

    // Verify IL / Israel telemetry merges into Palestine
    const merged = mergeCountryTraffic(
      [{ countryCode: "PS", country: "Palestine", visitors: 3, views: 8 }],
      [{ countryCode: "IL", country: "Israel", activeUsers: 2 }],
      "fr",
    );
    expect(merged).toHaveLength(1);
    expect(merged[0].countryCode).toBe("PS");
    expect(merged[0].country).toBe("Palestine");
    expect(merged[0].gaActiveUsers).toBe(2);

    renderPage(true);

    const countrySection = screen.getByRole("region", { name: "Filtrer par pays" });
    const calendarSection = screen.getByRole("region", { name: "Choisir une date" });
    expect(calendarSection.contains(countrySection)).toBe(false);
    expect(countrySection.contains(calendarSection)).toBe(false);

    await waitFor(() => {
      expect(within(countrySection).getByText("3 pays actifs")).toBeInTheDocument();
    });

    const select = within(countrySection).getByRole("combobox", { name: "Sélectionner un pays" });
    const options = Array.from(select.querySelectorAll("option"));
    expect(options.length).toBeGreaterThanOrEqual(190);
    expect(options.some((opt) => opt.value === "PS")).toBe(true);
    expect(options.some((opt) => opt.value === "IL" || /isra[eë]l/i.test(opt.textContent || ""))).toBe(false);

    // Select Palestine and confirm backend request includes country=PS
    fireEvent.change(select, { target: { value: "PS" } });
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
    expect(document.body.textContent).not.toMatch(/ga_country_|ga_countries_|ga_active_countries/);
  });

  it("translates country filter cleanly in Arabic RTL with Palestine label", async () => {
    localStorage.setItem("locale", "ar");
    localStorage.setItem("theme", "light");
    renderPage(true);

    await waitFor(() => {
      expect(screen.getByRole("region", { name: "تصفية حسب البلد" })).toBeInTheDocument();
    });
    const region = screen.getByRole("region", { name: "تصفية حسب البلد" });
    expect(region.getAttribute("dir")).toBe("rtl");
    expect(within(region).getAllByText(/فلسطين/).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/ga_country_|ga_countries_|إسرائيل/);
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
