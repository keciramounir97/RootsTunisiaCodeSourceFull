import { Inject, Injectable, Logger } from "@nestjs/common";
import type { Knex } from "knex";
import * as crypto from "crypto";
import {
  fillSeries,
  resolveAnalyticsWindow,
  type AnalyticsGranularity,
  type AnalyticsQuery,
} from "./analytics-window";
import {
  aggregateCountryRows,
  cleanIpCandidate,
  countryCodesForFilter,
  countryFromAcceptLanguage,
  countryFromTimeZone,
  isPublicIp,
  lookupCountryOffline,
  normalizeCountryCode,
  normalizeCountryFilter,
  normalizeCountryLabel,
} from "./analytics-country";

type CollectPayload = {
  path?: string;
  title?: string;
  referrer?: string;
  locale?: string;
  sessionId?: string;
  visitorId?: string;
  timeZone?: string;
  acceptLanguage?: string;
  countryCode?: string;
  userAgent?: string;
  ip?: string;
};

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);
  private tableReady = false;
  private readonly ipCountryCache = new Map<string, { code: string | null; expiresAt: number }>();

  constructor(@Inject("KnexConnection") private readonly knex: Knex) {}

  async ensureTable() {
    if (this.tableReady) return;
    if (!(await this.knex.schema.hasTable("analytics_pageviews"))) {
      await this.knex.schema.createTable("analytics_pageviews", (t) => {
        t.bigIncrements("id");
        t.string("path", 500).notNullable().index();
        t.string("title", 500).nullable();
        t.string("referrer", 1000).nullable();
        t.string("locale", 16).nullable().index();
        t.string("country_code", 8).nullable().index();
        t.string("session_id", 64).nullable().index();
        t.string("visitor_hash", 64).nullable().index();
        t.string("user_agent", 500).nullable();
        t.timestamp("created_at").defaultTo(this.knex.fn.now()).index();
      });
      this.logger.log("Created analytics_pageviews table");
    } else if (!(await this.knex.schema.hasColumn("analytics_pageviews", "country_code"))) {
      await this.knex.schema.alterTable("analytics_pageviews", (t) => {
        t.string("country_code", 8).nullable().index();
      });
      this.logger.log("Added country_code column to analytics_pageviews table");
    }

    // Ensure composite index (created_at, country_code) for fast range + country scans
    try {
      const [existing] = (await this.knex.raw(
        "SHOW INDEX FROM `analytics_pageviews` WHERE Key_name = 'idx_analytics_created_country'",
      )) as any;
      if (!existing || existing.length === 0) {
        await this.knex.raw(
          "CREATE INDEX `idx_analytics_created_country` ON `analytics_pageviews` (`created_at`, `country_code`)",
        );
      }
    } catch {
      // Ignore if DB engine doesn't support SHOW INDEX or index already exists
    }

    this.tableReady = true;
  }

  private visitorHash(ip?: string, ua?: string, visitorId?: string, sessionId?: string) {
    const cleanIp = cleanIpCandidate(ip);
    const cleanVid = visitorId ? String(visitorId).trim().slice(0, 80) : "";
    const cleanSid = sessionId ? String(sessionId).trim().slice(0, 80) : "";
    let raw: string;
    if (cleanIp && isPublicIp(cleanIp)) {
      raw = `${cleanIp}|${(ua || "").slice(0, 180)}`;
    } else if (cleanVid) {
      raw = `vid:${cleanVid}`;
    } else if (cleanSid) {
      raw = `sid:${cleanSid}`;
    } else {
      raw = `0.0.0.0|${(ua || "").slice(0, 180)}`;
    }
    return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 32);
  }

  private async fetchGeoJson(url: string, timeoutMs = 1500): Promise<any | null> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  private async lookupCountryByIp(rawIp?: string): Promise<string | null> {
    const ip = cleanIpCandidate(rawIp);
    if (!ip || !isPublicIp(ip)) return null;

    // 1. Instant local offline MaxMind GeoIP lookup (<0.05ms, zero rate limits)
    const offline = lookupCountryOffline(ip);
    if (offline) return offline;

    // 2. Cached remote lookup fallback
    const now = Date.now();
    const cached = this.ipCountryCache.get(ip);
    if (cached && cached.expiresAt > now) return cached.code;

    if (this.ipCountryCache.size >= 5000) {
      const oldestKey = this.ipCountryCache.keys().next().value;
      if (oldestKey !== undefined) this.ipCountryCache.delete(oldestKey);
    }

    // 3. Multi-provider backup HTTP lookup if offline DB didn't cover this IP
    let code: string | null = null;
    const primary = await this.fetchGeoJson(`https://api.country.is/${encodeURIComponent(ip)}`, 1500);
    code = normalizeCountryCode(primary?.country);

    if (!code) {
      const secondary = await this.fetchGeoJson(`https://ipwho.is/${encodeURIComponent(ip)}`, 1500);
      if (secondary?.success !== false) {
        code = normalizeCountryCode(secondary?.country_code || secondary?.country);
      }
    }

    this.ipCountryCache.set(ip, {
      code,
      expiresAt: now + (code ? 24 * 60 * 60_000 : 2 * 60_000),
    });
    return code;
  }

  private async resolveVisitorCountry(payload: CollectPayload): Promise<string | null> {
    const fromHeaderOrBody = normalizeCountryCode(payload.countryCode);
    if (fromHeaderOrBody) return fromHeaderOrBody;

    const fromIp = await this.lookupCountryByIp(payload.ip);
    if (fromIp) return fromIp;

    const fromTz = countryFromTimeZone(payload.timeZone);
    if (fromTz) return fromTz;

    return countryFromAcceptLanguage(payload.acceptLanguage);
  }

  async collect(payload: CollectPayload) {
    await this.ensureTable();
    const path = String(payload.path || "/").slice(0, 500);
    if (!path.startsWith("/")) return { ok: false };
    // Never store admin/API noise as public pageviews
    if (path.startsWith("/admin") || path.startsWith("/api")) return { ok: true, skipped: true };

    const countryCode = await this.resolveVisitorCountry(payload);
    const vHash = this.visitorHash(payload.ip, payload.userAgent, payload.visitorId, payload.sessionId);
    const sid = payload.sessionId ? String(payload.sessionId).slice(0, 64) : null;

    await this.knex("analytics_pageviews").insert({
      path,
      title: payload.title ? String(payload.title).slice(0, 500) : null,
      referrer: payload.referrer ? String(payload.referrer).slice(0, 1000) : null,
      locale: payload.locale ? String(payload.locale).slice(0, 16) : null,
      country_code: countryCode,
      session_id: sid,
      visitor_hash: vHash,
      user_agent: payload.userAgent ? String(payload.userAgent).slice(0, 500) : null,
    });

    // Self-heal earlier NULL country rows from this same visitor/session (non-blocking)
    if (countryCode && (vHash || sid)) {
      const cutoffSec = Math.floor(Date.now() / 1000) - 30 * 86400;
      void this.knex("analytics_pageviews")
        .whereNull("country_code")
        .andWhereRaw("created_at >= FROM_UNIXTIME(?)", [cutoffSec])
        .andWhere((qb) => {
          if (vHash) qb.where("visitor_hash", vHash);
          if (sid) qb.orWhere("session_id", sid);
        })
        .update({ country_code: countryCode })
        .catch(() => {});
    }

    return { ok: true, countryCode };
  }

  async getLive(input: number | AnalyticsQuery = 30) {
    await this.ensureTable();
    const query: AnalyticsQuery = typeof input === "number" ? { minutes: input } : input || {};
    const window = resolveAnalyticsWindow(query);
    const selectedCountry = normalizeCountryFilter(query.country);
    const filterCodes = countryCodesForFilter(selectedCountry);
    const fromSec = Math.floor(window.from.getTime() / 1000);
    const toSec = Math.floor(window.to.getTime() / 1000);
    const sessionOffset = await this.sessionOffsetMinutes();
    const bucketSql = this.bucketSql(window.granularity, window.tzOffsetMinutes - sessionOffset);
    // Sargable range condition so MySQL uses the created_at / (created_at, country_code) index
    const inWindow = "created_at >= FROM_UNIXTIME(?) AND created_at < FROM_UNIXTIME(?)";
    const bounds = [fromSec, toSec];

    const filteredBase = () => {
      const qb = this.knex("analytics_pageviews").whereRaw(inWindow, bounds);
      if (filterCodes.length > 0) {
        qb.whereIn("country_code", filterCodes);
      }
      return qb;
    };

    const [
      [activeSessionsRow],
      [activeVisitorsRow],
      [pageviewsRow],
      topPages,
      byLocaleRows,
      rawCountryRows,
      [unknownCountryRow],
      recent,
      byBucket,
    ] = await Promise.all([
      filteredBase().countDistinct({ c: "session_id" }),
      filteredBase().countDistinct({ c: "visitor_hash" }),
      filteredBase().count({ c: "*" }),
      filteredBase()
        .select("path")
        .count({ views: "*" })
        .groupBy("path")
        .orderBy("views", "desc")
        .limit(12),
      filteredBase()
        .select(this.knex.raw("COALESCE(NULLIF(TRIM(locale), ''), '—') as locale"))
        .count({ views: "*" })
        .groupByRaw("COALESCE(NULLIF(TRIM(locale), ''), '—')")
        .orderBy("views", "desc")
        .limit(12),
      // Always aggregate countries across the entire selected time window (unfiltered by country)
      // so admins always see exact visitor counts per country and can switch freely.
      this.knex("analytics_pageviews")
        .select("country_code")
        .count({ views: "*" })
        .countDistinct({ visitors: "visitor_hash" })
        .whereRaw(inWindow, bounds)
        .whereNotNull("country_code")
        .andWhereRaw("TRIM(country_code) <> ''")
        .groupBy("country_code"),
      this.knex("analytics_pageviews")
        .count({ views: "*" })
        .countDistinct({ visitors: "visitor_hash" })
        .whereRaw(inWindow, bounds)
        .andWhere((qb) => {
          qb.whereNull("country_code").orWhereRaw("TRIM(country_code) = ''");
        }),
      filteredBase()
        .select("path", "title", "locale", "country_code", "referrer", "created_at")
        .orderBy("created_at", "desc")
        .limit(25),
      filteredBase()
        .select(this.knex.raw(`${bucketSql} as bucket`))
        .count({ views: "*" })
        .groupBy("bucket")
        .orderBy("bucket", "asc"),
    ]);

    const byCountry = aggregateCountryRows(
      (rawCountryRows || []).map((r: any) => ({
        countryCode: r.country_code,
        views: Number(r.views || 0),
        visitors: Number(r.visitors || 0),
      })),
    );

    const sparse = byBucket.map((r: any) => ({ t: String(r.bucket ?? ""), views: Number(r.views || 0) }));

    return {
      windowMinutes: window.windowMinutes,
      range: window.range,
      from: window.from.toISOString(),
      to: window.to.toISOString(),
      anchorDate: window.anchorDate,
      tzOffsetMinutes: window.tzOffsetMinutes,
      selectedCountry,
      activeSessions: Number((activeSessionsRow as any)?.c || 0),
      activeVisitors: Number((activeVisitorsRow as any)?.c || 0),
      pageviews: Number((pageviewsRow as any)?.c || 0),
      unknownCountryVisitors: Number((unknownCountryRow as any)?.visitors || 0),
      unknownCountryViews: Number((unknownCountryRow as any)?.views || 0),
      topPages: topPages.map((r: any) => ({ path: r.path, views: Number(r.views || 0) })),
      byLocale: byLocaleRows.map((r: any) => ({
        locale: String(r.locale || "—"),
        views: Number(r.views || 0),
      })),
      byCountry,
      recent: (recent || []).map((r: any) => ({
        ...r,
        country_code: normalizeCountryCode(r.country_code),
      })),
      series: fillSeries(sparse, window.from, window.to, window.granularity, window.tzOffsetMinutes),
      seriesGranularity: window.granularity,
      source: "first_party",
      generatedAt: new Date().toISOString(),
    };
  }

  private async sessionOffsetMinutes(): Promise<number> {
    try {
      const raw = await this.knex.raw("SELECT TIMESTAMPDIFF(MINUTE, UTC_TIMESTAMP(), NOW()) AS off");
      const rows = Array.isArray(raw) ? raw[0] : raw?.rows;
      const first = Array.isArray(rows) ? rows[0] : rows;
      const off = Number(first?.off);
      return Number.isFinite(off) ? off : 0;
    } catch (err: any) {
      this.logger.warn(`analytics timezone lookup failed: ${err?.message || err}`);
      return 0;
    }
  }

  private bucketSql(granularity: AnalyticsGranularity, shiftMinutes: number): string {
    const shift = Math.trunc(Number.isFinite(shiftMinutes) ? shiftMinutes : 0);
    const expr = shift === 0 ? "created_at" : `DATE_ADD(created_at, INTERVAL ${shift} MINUTE)`;
    const fmt =
      granularity === "minute"
        ? "%Y-%m-%d %H:%i"
        : granularity === "hour"
          ? "%Y-%m-%d %H:00"
          : granularity === "day"
            ? "%Y-%m-%d"
            : "%Y-%m";
    return `DATE_FORMAT(${expr}, '${fmt}')`;
  }

  private formatYmdInOffset(date: Date, tzOffsetMinutes: number): string {
    const shifted = new Date(date.getTime() + tzOffsetMinutes * 60_000);
    const y = shifted.getUTCFullYear();
    const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
    const d = String(shifted.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  getGaConfigStatus() {
    const measurementId = String(
      process.env.GA_MEASUREMENT_ID || process.env.VITE_GA_MEASUREMENT_ID || "G-X750JBGTXR",
    ).trim();
    const propertyId = String(process.env.GA4_PROPERTY_ID || "566029672")
      .trim()
      .replace(/^properties\//, "");
    const searchConsoleVerification = String(process.env.GOOGLE_SITE_VERIFICATION || "").trim();
    const hasServiceAccount = Boolean(
      process.env.GA_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_APPLICATION_CREDENTIALS,
    );
    return {
      measurementId: measurementId || null,
      propertyId: propertyId || null,
      measurementConfigured: Boolean(measurementId),
      propertyConfigured: Boolean(propertyId),
      dataApiConfigured: Boolean(propertyId && hasServiceAccount),
      searchConsoleVerification: searchConsoleVerification || null,
      searchConsoleConfigured: Boolean(searchConsoleVerification),
    };
  }

  /**
   * Optional Google Analytics Data API pull.
   * Uses runRealtimeReport for Live windows and runReport for calendar Day/Week/Month/Year windows.
   */
  async getGaRealtime(country?: string, query?: AnalyticsQuery) {
    const status = this.getGaConfigStatus();
    const selectedCountry = normalizeCountryFilter(country);
    if (!status.dataApiConfigured) {
      return {
        configured: false,
        selectedCountry,
        message: status.propertyId
          ? "Google Analytics property is configured. Add GA_SERVICE_ACCOUNT_JSON to load realtime users from the Data API."
          : "Set GA_MEASUREMENT_ID, GA4_PROPERTY_ID, and GA_SERVICE_ACCOUNT_JSON to connect Google Analytics realtime metrics.",
        status,
      };
    }

    try {
      const token = await this.getGoogleAccessToken();
      const propertyId = String(status.propertyId || "").replace(/^properties\//, "");
      const headers = {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      };

      const filterCodes = countryCodesForFilter(selectedCountry);
      const isHistoricalWindow = Boolean(query && query.range && query.range !== "live");

      if (isHistoricalWindow && query) {
        const win = resolveAnalyticsWindow(query);
        const startDate = this.formatYmdInOffset(win.from, win.tzOffsetMinutes);
        const endDate = this.formatYmdInOffset(
          new Date(win.to.getTime() - 1000),
          win.tzOffsetMinutes,
        );
        const reportEndpoint = `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`;

        const screensBody: Record<string, any> = {
          dateRanges: [{ startDate, endDate }],
          dimensions: [{ name: "pagePath" }],
          metrics: [{ name: "totalUsers" }, { name: "screenPageViews" }],
          limit: 12,
        };
        if (filterCodes.length > 0) {
          screensBody.dimensionFilter = {
            filter: {
              fieldName: "countryId",
              inListFilter: { values: filterCodes },
            },
          };
        }

        const [screensRes, countryRes] = await Promise.all([
          fetch(reportEndpoint, { method: "POST", headers, body: JSON.stringify(screensBody) }),
          fetch(reportEndpoint, {
            method: "POST",
            headers,
            body: JSON.stringify({
              dateRanges: [{ startDate, endDate }],
              dimensions: [{ name: "countryId" }, { name: "country" }],
              metrics: [{ name: "totalUsers" }, { name: "screenPageViews" }],
              limit: 250,
            }),
          }),
        ]);

        const screensJson: any = await screensRes.json();
        if (!screensRes.ok) {
          return {
            configured: true,
            selectedCountry,
            error: screensJson?.error?.message || `GA API HTTP ${screensRes.status}`,
            status,
          };
        }

        const rows = Array.isArray(screensJson.rows)
          ? screensJson.rows.map((row: any) => ({
              page: row.dimensionValues?.[0]?.value || "(not set)",
              activeUsers: Number(row.metricValues?.[0]?.value || 0),
            }))
          : [];

        let byCountry: { countryCode: string; country: string; activeUsers: number; views?: number }[] = [];
        if (countryRes.ok) {
          const countryJson: any = await countryRes.json();
          const merged = aggregateCountryRows(
            Array.isArray(countryJson.rows)
              ? countryJson.rows.map((row: any) => {
                  const rawCode = row.dimensionValues?.[0]?.value;
                  const rawName = row.dimensionValues?.[1]?.value;
                  const users = Number(row.metricValues?.[0]?.value || 0);
                  const views = Number(row.metricValues?.[1]?.value || 0);
                  return {
                    countryCode: rawCode,
                    country: normalizeCountryLabel(rawName, rawCode),
                    visitors: users,
                    views,
                  };
                })
              : [],
          );
          byCountry = merged.map((m) => ({
            countryCode: m.countryCode,
            country: m.country,
            activeUsers: m.visitors,
            views: m.views,
          }));
        }

        const activeUsers =
          filterCodes.length > 0
            ? byCountry
                .filter((c) => filterCodes.includes(c.countryCode))
                .reduce((sum, c) => sum + c.activeUsers, 0)
            : byCountry.reduce((sum, c) => sum + c.activeUsers, 0);

        return {
          configured: true,
          selectedCountry,
          activeUsers,
          topScreens: rows,
          byCountry,
          status,
          generatedAt: new Date().toISOString(),
          source: "google_analytics_realtime",
        };
      }

      const endpoint = `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runRealtimeReport`;
      const screensBody: Record<string, any> = {
        dimensions: [{ name: "unifiedScreenName" }],
        metrics: [{ name: "activeUsers" }],
        limit: 12,
      };
      if (filterCodes.length > 0) {
        screensBody.dimensionFilter = {
          filter: {
            fieldName: "countryId",
            inListFilter: { values: filterCodes },
          },
        };
      }

      const [screensRes, countryRes] = await Promise.all([
        fetch(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify(screensBody),
        }),
        fetch(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify({
            dimensions: [{ name: "countryId" }, { name: "country" }],
            metrics: [{ name: "activeUsers" }],
            limit: 250,
          }),
        }),
      ]);

      const screensJson: any = await screensRes.json();
      if (!screensRes.ok) {
        return {
          configured: true,
          selectedCountry,
          error: screensJson?.error?.message || `GA API HTTP ${screensRes.status}`,
          status,
        };
      }

      const rows = Array.isArray(screensJson.rows)
        ? screensJson.rows.map((row: any) => ({
            page: row.dimensionValues?.[0]?.value || "(not set)",
            activeUsers: Number(row.metricValues?.[0]?.value || 0),
          }))
        : [];
      const activeUsers = rows.reduce((sum: number, r: any) => sum + (r.activeUsers || 0), 0);

      let byCountry: { countryCode: string; country: string; activeUsers: number }[] = [];
      if (countryRes.ok) {
        const countryJson: any = await countryRes.json();
        const merged = aggregateCountryRows(
          Array.isArray(countryJson.rows)
            ? countryJson.rows.map((row: any) => {
                const rawCode = row.dimensionValues?.[0]?.value;
                const rawName = row.dimensionValues?.[1]?.value;
                const count = Number(row.metricValues?.[0]?.value || 0);
                return {
                  countryCode: rawCode,
                  country: normalizeCountryLabel(rawName, rawCode),
                  visitors: count,
                  views: count,
                };
              })
            : [],
        );
        byCountry = merged.map((m) => ({
          countryCode: m.countryCode,
          country: m.country,
          activeUsers: m.visitors,
        }));
      }

      return {
        configured: true,
        selectedCountry,
        activeUsers,
        topScreens: rows,
        byCountry,
        status,
        generatedAt: new Date().toISOString(),
        source: "google_analytics_realtime",
      };
    } catch (err: any) {
      this.logger.warn(`GA realtime failed: ${err?.message || err}`);
      return { configured: true, selectedCountry, error: err?.message || String(err), status };
    }
  }

  private async getGoogleAccessToken(): Promise<string> {
    const raw = process.env.GA_SERVICE_ACCOUNT_JSON;
    if (!raw) throw new Error("GA_SERVICE_ACCOUNT_JSON missing");
    const sa = JSON.parse(raw);
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
    const claim = Buffer.from(
      JSON.stringify({
        iss: sa.client_email,
        scope: "https://www.googleapis.com/auth/analytics.readonly",
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600,
      }),
    ).toString("base64url");
    const unsigned = `${header}.${claim}`;
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(unsigned);
    const signature = signer.sign(sa.private_key, "base64url");
    const jwt = `${unsigned}.${signature}`;

    const body = new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    });
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const tokenJson: any = await tokenRes.json();
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(tokenJson?.error_description || tokenJson?.error || "Failed to obtain Google access token");
    }
    return tokenJson.access_token as string;
  }
}
