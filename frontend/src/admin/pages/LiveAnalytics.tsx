import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, BarChart3, Eye, Globe2, Info, MapPin, RefreshCcw, Users } from "lucide-react";
import { api } from "../../api/client";
import { useTranslation } from "../../context/TranslationContext";
import AnalyticsCalendar, {
  todayYmd,
  tzOffsetMinutesForYmd,
  type AnalyticsRangeMode,
} from "../components/AnalyticsCalendar";
import AnalyticsCountryFilter from "../components/AnalyticsCountryFilter";
import {
  MAGHREB_FILTER_CODE,
  getCountryDisplayName,
  mergeCountryTraffic,
} from "../utils/countries";

type LivePayload = {
  live?: {
    windowMinutes?: number;
    range?: string;
    from?: string;
    to?: string;
    anchorDate?: string | null;
    selectedCountry?: string | null;
    activeSessions?: number;
    activeVisitors?: number;
    pageviews?: number;
    unknownCountryVisitors?: number;
    unknownCountryViews?: number;
    topPages?: { path: string; views: number }[];
    byLocale?: { locale: string; views: number }[];
    byCountry?: { countryCode: string; country: string; visitors: number; views: number }[];
    recent?: {
      path: string;
      title?: string;
      locale?: string;
      country_code?: string | null;
      referrer?: string;
      created_at: string;
    }[];
    series?: { t: string; views: number }[];
    source?: string;
    generatedAt?: string;
    seriesGranularity?: string;
  };
  googleAnalytics?: {
    configured?: boolean;
    selectedCountry?: string | null;
    activeUsers?: number;
    topScreens?: { page: string; activeUsers: number }[];
    byCountry?: { countryCode?: string; country: string; activeUsers: number; views?: number }[];
    error?: string;
    message?: string;
    source?: string;
  };
  config?: {
    measurementId?: string | null;
    propertyId?: string | null;
    measurementConfigured?: boolean;
    propertyConfigured?: boolean;
    dataApiConfigured?: boolean;
    searchConsoleVerification?: string | null;
    searchConsoleConfigured?: boolean;
  };
};

const SENSITIVE_CONFIG_TEXT =
  /\b(?:VITE|GA4?|GOOGLE)_[A-Z0-9_]+\b|\bG-[A-Z0-9]{4,}\b|service account|compte de service|cuenta de servicio|account di servizio|kont tas-servizz/i;

/** Drop setup instructions, env keys, and raw Google IDs from admin copy. */
export function publicAnalyticsNotice(...parts: Array<string | null | undefined>): string | null {
  for (const part of parts) {
    const text = String(part || "").trim();
    if (!text || SENSITIVE_CONFIG_TEXT.test(text)) continue;
    return text;
  }
  return null;
}

function isLiveStats(value: unknown): value is NonNullable<LivePayload["live"]> {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return "pageviews" in row || "activeVisitors" in row || "activeSessions" in row || "series" in row;
}

/** Accept the Nest envelope, a double wrap, or a flat live object. */
export function readLivePayload(payload: unknown): LivePayload {
  let current: unknown = payload;
  for (let depth = 0; depth < 3; depth += 1) {
    if (!current || typeof current !== "object") break;
    const row = current as Record<string, unknown>;
    if (row.live || row.config || row.googleAnalytics) {
      return row as LivePayload;
    }
    if (isLiveStats(row)) {
      return { live: row };
    }
    if (row.data && typeof row.data === "object") {
      current = row.data;
      continue;
    }
    break;
  }
  return {};
}

function metricValue(value: number | undefined, hasData: boolean, loading: boolean): number | string {
  if (!hasData && loading) return "…";
  return value ?? 0;
}

function sourceLabel(
  t: (key: string, fallback?: string) => string,
  source?: string,
): string {
  const key = String(source || "first_party").trim() || "first_party";
  if (key === "first_party") return t("first_party", "First-party");
  if (key === "google_analytics_realtime") return t("google_analytics_realtime", "Google Analytics");
  return t(key, key);
}

export default function LiveAnalytics() {
  const { t, isRtl, locale } = useTranslation();
  const [data, setData] = useState<LivePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(30);
  const [anchor, setAnchor] = useState(todayYmd);
  const [range, setRange] = useState<AnalyticsRangeMode>("day");
  const [selectedCountry, setSelectedCountry] = useState<string>("");

  const liveMinutesLabel = useMemo(() => {
    if (minutes < 60) return t("last_n_minutes", "Last {n} minutes").replace("{n}", String(minutes));
    const hours = Math.round(minutes / 60);
    return t("last_n_hours", "Last {n} hours").replace("{n}", String(hours));
  }, [minutes, t]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      const tzAnchor = range === "live" ? todayYmd() : anchor;
      const params = new URLSearchParams();
      params.set("tzOffset", String(tzOffsetMinutesForYmd(tzAnchor)));
      if (range === "live") {
        params.set("minutes", String(minutes));
        params.set("range", "live");
      } else {
        params.set("date", anchor);
        params.set("range", range);
      }
      if (selectedCountry) {
        params.set("country", selectedCountry);
      }
      try {
        const res = await api.get(`/admin/analytics/live?${params.toString()}`);
        setData(readLivePayload(res.data ?? res));
      } catch (err: any) {
        setError(err?.userMessage || err?.message || t("live_analytics_load_error", "Failed to load Google Analytics"));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [anchor, minutes, range, selectedCountry, t],
  );

  useEffect(() => {
    void load();
    const pollMs = range === "live" || anchor === todayYmd() ? 15000 : 60000;
    const id = window.setInterval(() => void load(true), pollMs);
    return () => window.clearInterval(id);
  }, [anchor, load, range]);

  useEffect(() => {
    const previous = document.title;
    document.title = `${t("live_analytics", "Google Analytics")} · ${t("map_breadcrumb_roots", "Roots Tunisia")}`;
    return () => {
      document.title = previous;
    };
  }, [t]);

  const live = data?.live;
  const ga = data?.googleAnalytics;
  const config = data?.config;
  const hasLive = Boolean(live);
  const dataApi = Boolean(config?.dataApiConfigured);
  const gaConfigured = ga?.configured === true || dataApi;
  const gaActiveUsers =
    gaConfigured && typeof ga?.activeUsers === "number" ? ga.activeUsers : live?.activeVisitors;
  const analyticsNotice = publicAnalyticsNotice(ga?.message, ga?.error);
  const series = live?.series || [];
  const maxSeries = Math.max(1, ...series.map((point) => point.views || 0));
  const seriesTotal = series.reduce((sum, point) => sum + (point.views || 0), 0);
  const byLocale = live?.byLocale || [];

  const mergedCountries = useMemo(
    () => mergeCountryTraffic(live?.byCountry || [], ga?.byCountry || [], locale),
    [live?.byCountry, ga?.byCountry, locale],
  );

  const summary = useMemo(() => {
    if (range === "live") return liveMinutesLabel;
    const [year, month, day] = anchor.split("-").map(Number);
    const anchorDate = new Date(year, (month || 1) - 1, day || 1);
    const format = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" });
    if (range === "day") return format.format(anchorDate);
    if (range === "week") {
      const start = new Date(anchorDate);
      const weekday = start.getDay();
      start.setDate(start.getDate() + (weekday === 0 ? -6 : 1 - weekday));
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return `${format.format(start)} – ${format.format(end)}`;
    }
    if (range === "month") {
      return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(anchorDate);
    }
    return String(year);
  }, [anchor, liveMinutesLabel, locale, range]);

  const maghrebAllLabel = t("ga_region_maghreb", "Maghreb (All 5)");
  const selectedCountryDisplay =
    selectedCountry === MAGHREB_FILTER_CODE
      ? maghrebAllLabel
      : selectedCountry
        ? `${getCountryDisplayName(selectedCountry, locale)} (${selectedCountry})`
        : null;

  const granularityLabel = t(
    `ga_bucket_${live?.seriesGranularity || "hour"}`,
    live?.seriesGranularity || "hour",
  );

  const unknownCountryVisitors = Number(live?.unknownCountryVisitors || 0);

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--foreground)]">
            {t("live_analytics", "Google Analytics")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--muted-foreground)]">
            {t(
              "live_analytics_desc",
              "Visitors by day, week, month, or year, plus the Google Analytics configuration.",
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="btn-base btn-outline-ink inline-flex items-center gap-2 px-3 py-2 text-sm"
        >
          <RefreshCcw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          {t("refresh", "Refresh")}
        </button>
      </header>

      {error ? (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      ) : null}

      {/* Separate Country Filter panel (independent from the calendar) */}
      <AnalyticsCountryFilter
        selectedCountry={selectedCountry}
        activeCountries={mergedCountries}
        locale={locale}
        isRtl={isRtl}
        labels={{
          title: t("ga_country_filter_title", "Filter by country"),
          subtitle: t(
            "ga_country_filter_subtitle",
            "Choose any country to view its visitors, or click an active country below.",
          ),
          allCountries: t("ga_country_all", "All countries"),
          searchPlaceholder: t("ga_country_search", "Search a country..."),
          selectLabel: t("ga_country_select_label", "Select country"),
          countriesWithVisitors: t("ga_countries_with_visitors", "Countries with visitors"),
          allCountriesGroup: t("ga_all_countries_group", "All countries"),
          zeroVisitorsGroup: t("ga_countries_zero_visitors", "0 visitors"),
          maghrebQuickFilter: t("ga_maghreb_quick_filter", "Quick filter — Maghreb countries"),
          maghrebAll: maghrebAllLabel,
          visitorsShort: t("ga_visitors_short", "visitors"),
          clearFilter: t("ga_country_reset", "Show all countries"),
          filteredBy: t("ga_filtered_by_country", "Filtered by country:"),
          noCountryVisitorsYet: t(
            "ga_no_country_visitors_yet",
            "No visitor countries recorded for this period yet.",
          ),
          noMatchingCountry: t("ga_no_country_match", "No matching country"),
          activeCountriesCount: t("ga_active_countries_count", "{n} active countries"),
        }}
        onCountryChange={setSelectedCountry}
      />

      <section className="grid items-start gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
        <AnalyticsCalendar
          anchor={anchor}
          range={range}
          locale={locale}
          isRtl={isRtl}
          summary={summary}
          minutes={minutes}
          labels={{
            live: t("ga_range_live", "Live"),
            day: t("ga_range_day", "Day"),
            week: t("ga_range_week", "Week"),
            month: t("ga_range_month", "Month"),
            year: t("ga_range_year", "Year"),
            prev: t("ga_calendar_prev", "Previous month"),
            next: t("ga_calendar_next", "Next month"),
            pick: t("ga_pick_date", "Choose a date"),
          }}
          onAnchorChange={setAnchor}
          onRangeChange={setRange}
          onMinutesChange={setMinutes}
        />

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <article className="easy-stat-card">
              <div className="easy-stat-icon gold">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <p>{t("active_visitors", "Active visitors")}</p>
                <strong>{metricValue(live?.activeVisitors, hasLive, loading)}</strong>
                <span>{selectedCountryDisplay ? `${summary} · ${selectedCountryDisplay}` : summary}</span>
              </div>
            </article>
            <article className="easy-stat-card">
              <div className="easy-stat-icon teal">
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <p>{t("active_sessions", "Active sessions")}</p>
                <strong>{metricValue(live?.activeSessions, hasLive, loading)}</strong>
                <span>{sourceLabel(t, live?.source)}</span>
              </div>
            </article>
            <article className="easy-stat-card">
              <div className="easy-stat-icon blue">
                <Eye className="h-5 w-5" />
              </div>
              <div>
                <p>{t("pageviews", "Pageviews")}</p>
                <strong>{metricValue(live?.pageviews, hasLive, loading)}</strong>
                <span>{granularityLabel}</span>
              </div>
            </article>
            <article className="easy-stat-card">
              <div className="easy-stat-icon purple">
                <BarChart3 className="h-5 w-5" />
              </div>
              <div>
                <p>{t("ga_active_users", "GA active users")}</p>
                <strong>{metricValue(gaActiveUsers, hasLive || gaConfigured, loading)}</strong>
                <span>
                  {gaConfigured
                    ? t("google_analytics_realtime", "Google Analytics")
                    : sourceLabel(t, "first_party")}
                </span>
              </div>
            </article>
          </div>

          <div className="surface-card rounded-xl border border-[var(--border)] p-4">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="font-semibold text-[var(--foreground)]">
                {t("traffic_over_time", "Traffic over time")}
              </h2>
              <span className="text-xs text-[var(--muted-foreground)]">
                {selectedCountryDisplay ? `${summary} · ${selectedCountryDisplay}` : summary}
              </span>
            </div>
            {seriesTotal === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)]">{t("no_data_yet", "No data yet")}</p>
            ) : (
              <div className="flex h-40 items-end gap-1">
                {series.map((point) => (
                  <div
                    key={point.t}
                    title={`${point.t}: ${point.views}`}
                    className="min-w-[3px] flex-1 rounded-t bg-[var(--gold)]/80"
                    style={{ height: `${Math.max(point.views > 0 ? 8 : 0, (point.views / maxSeries) * 100)}%` }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="surface-card rounded-xl border border-[var(--border)] p-4">
          <h2 className="mb-3 font-semibold text-[var(--foreground)]">{t("top_pages", "Top pages")}</h2>
          <ul className="space-y-2">
            {(live?.topPages || []).length === 0 ? (
              <li className="text-sm text-[var(--muted-foreground)]">{t("no_data_yet", "No data yet")}</li>
            ) : (
              (live?.topPages || []).map((row) => (
                <li key={row.path} className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate font-mono text-[var(--foreground)]">{row.path}</span>
                  <span className="shrink-0 font-semibold text-[var(--gold)]">{row.views ?? 0}</span>
                </li>
              ))
            )}
          </ul>
        </div>

        <div className="surface-card rounded-xl border border-[var(--border)] p-4">
          <h2 className="mb-3 font-semibold text-[var(--foreground)]">
            {t("recent_pageviews", "Recent pageviews")}
          </h2>
          <div className="max-h-80 space-y-2 overflow-auto">
            {(live?.recent || []).length === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)]">{t("no_data_yet", "No data yet")}</p>
            ) : (
              (live?.recent || []).map((row, idx) => (
                <div key={`${row.created_at}-${idx}`} className="border-b border-[var(--border)]/60 pb-2 text-sm">
                  <div className="truncate font-mono text-[var(--foreground)]">{row.path || "/"}</div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                    <span className="uppercase">{row.locale || "—"}</span>
                    {row.country_code ? (
                      <span className="inline-flex items-center gap-1">
                        <span>·</span>
                        <MapPin className="h-3 w-3 text-[var(--gold)]" aria-hidden="true" />
                        <span className="font-mono text-[10px] font-semibold uppercase text-[var(--foreground)]">
                          {row.country_code}
                        </span>
                        <span>{getCountryDisplayName(row.country_code, locale)}</span>
                      </span>
                    ) : null}
                    {row.created_at ? <span>· {new Date(row.created_at).toLocaleString(locale)}</span> : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="surface-card rounded-xl border border-[var(--border)] p-4">
          <div className="mb-3 flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
            <h2 className="font-semibold text-[var(--foreground)]">
              {t("traffic_by_locale", "Traffic by locale")}
            </h2>
          </div>
          <ul className="space-y-2">
            {byLocale.length === 0 ? (
              <li className="text-sm text-[var(--muted-foreground)]">{t("no_data_yet", "No data yet")}</li>
            ) : (
              byLocale.map((row) => (
                <li key={row.locale} className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate uppercase text-[var(--foreground)]">{row.locale || "—"}</span>
                  <span className="shrink-0 font-semibold text-[var(--gold)]">{row.views ?? 0}</span>
                </li>
              ))
            )}
          </ul>
        </div>

        <div className="surface-card rounded-xl border border-[var(--border)] p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe2 className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
              <h2 className="font-semibold text-[var(--foreground)]">
                {t("traffic_by_country", "Traffic by country")}
              </h2>
            </div>
            {selectedCountry ? (
              <button
                type="button"
                onClick={() => setSelectedCountry("")}
                className="text-xs font-medium text-[var(--gold)] underline-offset-2 hover:underline cursor-pointer"
              >
                {t("ga_country_all", "All countries")}
              </button>
            ) : null}
          </div>
          {analyticsNotice && mergedCountries.length === 0 ? (
            <p className="mb-2 text-xs text-[var(--muted-foreground)]">{analyticsNotice}</p>
          ) : null}
          <ul className="space-y-1.5">
            {mergedCountries.length === 0 ? (
              <li className="text-sm text-[var(--muted-foreground)]">{t("no_data_yet", "No data yet")}</li>
            ) : (
              mergedCountries.map((row) => {
                const isSelected = selectedCountry === row.countryCode;
                return (
                  <li key={row.countryCode}>
                    <button
                      type="button"
                      onClick={() => setSelectedCountry(isSelected ? "" : row.countryCode)}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg border px-2.5 py-1.5 text-sm transition-colors cursor-pointer ${
                        isSelected
                          ? "border-[var(--gold)] bg-[var(--muted)] font-semibold text-[var(--foreground)]"
                          : "border-transparent text-[var(--foreground)] hover:border-[var(--border)] hover:bg-[var(--muted)]/60"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2 truncate">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--gold)]" aria-hidden="true" />
                        <span className="rounded border border-[var(--gold)]/35 bg-[var(--muted)] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--foreground)]">
                          {row.countryCode}
                        </span>
                        <span className="truncate">{row.country}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="font-semibold text-[var(--gold)]">{row.visitors}</span>
                        {row.views > 0 ? (
                          <span className="text-xs text-[var(--muted-foreground)]">
                            ({row.views} {t("pageviews", "Pageviews").toLowerCase()})
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
          {unknownCountryVisitors > 0 ? (
            <p className="mt-3 flex items-center gap-1.5 border-t border-[var(--border)]/60 pt-2.5 text-xs text-[var(--muted-foreground)]">
              <Info className="h-3.5 w-3.5 shrink-0 text-[var(--gold)]" aria-hidden="true" />
              <span>
                {t("ga_unattributed_visitors", "{n} earlier visitors without country data").replace(
                  "{n}",
                  String(unknownCountryVisitors),
                )}
              </span>
            </p>
          ) : null}
          {(ga?.topScreens || []).length > 0 ? (
            <ul className="mt-4 space-y-1 border-t border-[var(--border)]/60 pt-3 text-sm">
              {ga!.topScreens!.map((row) => (
                <li key={row.page} className="flex justify-between gap-2 text-[var(--foreground)]">
                  <span className="truncate">{row.page}</span>
                  <span className="font-semibold text-[var(--gold)]">{row.activeUsers ?? 0}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>
    </div>
  );
}
