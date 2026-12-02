import { useMemo, useState } from "react";
import { Globe2, Search, X } from "lucide-react";
import {
  ALL_COUNTRIES,
  countryFlag,
  getCountryDisplayName,
  type MergedCountryTraffic,
} from "../utils/countries";

export type CountryFilterLabels = {
  title: string;
  subtitle: string;
  allCountries: string;
  searchPlaceholder: string;
  selectLabel: string;
  countriesWithVisitors: string;
  allCountriesGroup: string;
  visitorsShort: string;
  clearFilter: string;
  filteredBy: string;
  noCountryVisitorsYet: string;
  activeCountriesCount: string;
};

type AnalyticsCountryFilterProps = {
  selectedCountry: string;
  activeCountries: MergedCountryTraffic[];
  locale: string;
  isRtl?: boolean;
  labels: CountryFilterLabels;
  onCountryChange: (countryCode: string) => void;
};

export default function AnalyticsCountryFilter({
  selectedCountry,
  activeCountries,
  locale,
  isRtl = false,
  labels,
  onCountryChange,
}: AnalyticsCountryFilterProps) {
  const [search, setSearch] = useState("");

  const localizedCountries = useMemo(() => {
    return ALL_COUNTRIES.map((c) => ({
      code: c.code,
      nameEn: c.nameEn,
      label: getCountryDisplayName(c.code, locale, c.nameEn),
    })).sort((a, b) => a.label.localeCompare(b.label, locale));
  }, [locale]);

  const activeByCode = useMemo(() => {
    const map = new Map<string, MergedCountryTraffic>();
    for (const row of activeCountries) {
      map.set(row.countryCode, row);
    }
    return map;
  }, [activeCountries]);

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return localizedCountries;
    return localizedCountries.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.code.toLowerCase() === q,
    );
  }, [localizedCountries, search]);

  const filteredActiveCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeCountries;
    return activeCountries.filter((row) => {
      const localized = getCountryDisplayName(row.countryCode, locale, row.country).toLowerCase();
      return (
        localized.includes(q) ||
        row.country.toLowerCase().includes(q) ||
        row.countryCode.toLowerCase() === q
      );
    });
  }, [activeCountries, locale, search]);

  const activeCodesInFilter = useMemo(
    () => new Set(filteredActiveCountries.map((row) => row.countryCode)),
    [filteredActiveCountries],
  );

  const remainingCountries = useMemo(
    () =>
      filteredCountries.filter(
        (c) => !activeCodesInFilter.has(c.code) || c.code === selectedCountry,
      ),
    [filteredCountries, activeCodesInFilter, selectedCountry],
  );

  const selectedLabel = selectedCountry
    ? getCountryDisplayName(selectedCountry, locale)
    : null;
  const selectedStats = selectedCountry ? activeByCode.get(selectedCountry) : undefined;
  const countBadge = labels.activeCountriesCount.replace("{n}", String(activeCountries.length));

  return (
    <section
      dir={isRtl ? "rtl" : "ltr"}
      aria-label={labels.title}
      className="surface-card rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5 text-[var(--card-foreground)] shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Globe2 className="h-4 w-4 text-[var(--gold)] shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--foreground)]">
              {labels.title}
            </h2>
            <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--muted)] px-2.5 py-0.5 text-xs font-medium text-[var(--foreground)]">
              {countBadge}
            </span>
          </div>
          <p className="text-xs text-[var(--muted-foreground)]">{labels.subtitle}</p>
        </div>

        {selectedCountry ? (
          <button
            type="button"
            onClick={() => onCountryChange("")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] transition-colors hover:border-[var(--gold)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{labels.clearFilter}</span>
          </button>
        ) : null}
      </div>

      {/* Search + All-countries selector */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={labels.searchPlaceholder}
            aria-label={labels.searchPlaceholder}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] py-2 ps-9 pe-8 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none transition-colors focus:border-[var(--gold)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]/40"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label={labels.clearFilter}
              className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div>
          <select
            aria-label={labels.selectLabel}
            value={selectedCountry}
            onChange={(e) => {
              setSearch("");
              onCountryChange(e.target.value);
            }}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] outline-none transition-colors focus:border-[var(--gold)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]/40 cursor-pointer"
          >
            <option value="">{`🌐 ${labels.allCountries}`}</option>
            {filteredActiveCountries.length > 0 ? (
              <optgroup label={labels.countriesWithVisitors}>
                {filteredActiveCountries.map((row) => {
                  const display = getCountryDisplayName(row.countryCode, locale, row.country);
                  return (
                    <option key={`active-${row.countryCode}`} value={row.countryCode}>
                      {`${countryFlag(row.countryCode)} ${display} (${row.visitors} ${labels.visitorsShort})`}
                    </option>
                  );
                })}
              </optgroup>
            ) : null}
            <optgroup label={labels.allCountriesGroup}>
              {remainingCountries
                .filter((c) => !activeCodesInFilter.has(c.code))
                .map((c) => (
                  <option key={c.code} value={c.code}>
                    {`${countryFlag(c.code)} ${c.label}`}
                  </option>
                ))}
            </optgroup>
          </select>
        </div>
      </div>

      {/* Active filter indicator */}
      {selectedLabel ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--gold)]/45 bg-[var(--muted)] px-3.5 py-2 text-xs text-[var(--foreground)]">
          <div className="flex flex-wrap items-center gap-2 font-medium">
            <span>{labels.filteredBy}</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-2.5 py-0.5 font-semibold text-[var(--primary-foreground)]">
              <span aria-hidden="true">{countryFlag(selectedCountry)}</span>
              <span>{selectedLabel}</span>
            </span>
            {selectedStats ? (
              <span className="text-[var(--muted-foreground)]">
                ({selectedStats.visitors} {labels.visitorsShort})
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Countries with visitors in this period */}
      <div className="space-y-2 border-t border-[var(--border)]/70 pt-3">
        <div className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          {labels.countriesWithVisitors}
        </div>
        {activeCountries.length === 0 ? (
          <p className="text-xs text-[var(--muted-foreground)]">{labels.noCountryVisitorsYet}</p>
        ) : (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={labels.countriesWithVisitors}>
            <button
              type="button"
              aria-pressed={selectedCountry === ""}
              onClick={() => onCountryChange("")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] ${
                selectedCountry === ""
                  ? "border-transparent bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm"
                  : "border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] hover:border-[var(--gold)]"
              }`}
            >
              <span>{labels.allCountries}</span>
            </button>
            {activeCountries.map((row) => {
              const isSelected = selectedCountry === row.countryCode;
              const display = getCountryDisplayName(row.countryCode, locale, row.country);
              return (
                <button
                  key={row.countryCode}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onCountryChange(isSelected ? "" : row.countryCode)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] ${
                    isSelected
                      ? "border-transparent bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm"
                      : "border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] hover:border-[var(--gold)]"
                  }`}
                >
                  <span aria-hidden="true">{countryFlag(row.countryCode)}</span>
                  <span>{display}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.25 text-[11px] font-bold ${
                      isSelected
                        ? "bg-black/20 text-[var(--primary-foreground)]"
                        : "bg-[var(--muted)] text-[var(--foreground)]"
                    }`}
                  >
                    {row.visitors}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
