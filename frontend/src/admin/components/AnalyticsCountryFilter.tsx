import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Compass,
  Globe2,
  MapPin,
  Search,
  Users,
  X,
} from "lucide-react";
import {
  MAGHREB_COUNTRY_CODES,
  MAGHREB_FILTER_CODE,
  buildRankedCountryOptions,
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
  zeroVisitorsGroup: string;
  maghrebQuickFilter: string;
  maghrebAll: string;
  visitorsShort: string;
  clearFilter: string;
  filteredBy: string;
  noCountryVisitorsYet: string;
  noMatchingCountry: string;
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

function CountryCodeBadge({
  code,
  active = false,
  muted = false,
}: {
  code: string;
  active?: boolean;
  muted?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider leading-none shrink-0 ${
        active
          ? "bg-black/20 text-[var(--primary-foreground)]"
          : muted
            ? "border border-[var(--border)] bg-[var(--muted)]/60 text-[var(--muted-foreground)]"
            : "border border-[var(--gold)]/35 bg-[var(--muted)] text-[var(--foreground)]"
      }`}
    >
      {code}
    </span>
  );
}

export default function AnalyticsCountryFilter({
  selectedCountry,
  activeCountries,
  locale,
  isRtl = false,
  labels,
  onCountryChange,
}: AnalyticsCountryFilterProps) {
  const [search, setSearch] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDropdownOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [dropdownOpen]);

  const activeByCode = useMemo(() => {
    const map = new Map<string, MergedCountryTraffic>();
    for (const row of activeCountries) {
      map.set(row.countryCode, row);
    }
    return map;
  }, [activeCountries]);

  // Strict visitor-count ranking: highest -> least (> 0), then all 0-visitor countries
  const { activeOptions, zeroOptions } = useMemo(
    () => buildRankedCountryOptions(activeCountries, locale),
    [activeCountries, locale],
  );

  const normalizedQuery = search.trim().toLowerCase();

  const filteredActiveOptions = useMemo(() => {
    if (!normalizedQuery) return activeOptions;
    return activeOptions.filter(
      (c) =>
        c.label.toLowerCase().includes(normalizedQuery) ||
        c.nameEn.toLowerCase().includes(normalizedQuery) ||
        c.code.toLowerCase() === normalizedQuery,
    );
  }, [activeOptions, normalizedQuery]);

  const filteredZeroOptions = useMemo(() => {
    if (!normalizedQuery) return zeroOptions;
    return zeroOptions.filter(
      (c) =>
        c.label.toLowerCase().includes(normalizedQuery) ||
        c.nameEn.toLowerCase().includes(normalizedQuery) ||
        c.code.toLowerCase() === normalizedQuery,
    );
  }, [zeroOptions, normalizedQuery]);

  const totalActiveVisitors = useMemo(
    () => activeCountries.reduce((sum, row) => sum + (row.visitors || 0), 0),
    [activeCountries],
  );

  // Fast Maghreb countries (TN, DZ, MA, LY, MR), ranked by live visitors desc with stable Maghreb order tie-break
  const maghrebItems = useMemo(() => {
    return MAGHREB_COUNTRY_CODES.map((code, idx) => {
      const stats = activeByCode.get(code);
      return {
        code,
        idx,
        label: getCountryDisplayName(code, locale),
        visitors: stats?.visitors ?? 0,
        views: stats?.views ?? 0,
      };
    }).sort((a, b) => b.visitors - a.visitors || b.views - a.views || a.idx - b.idx);
  }, [activeByCode, locale]);

  const maghrebTotalVisitors = useMemo(
    () => maghrebItems.reduce((sum, item) => sum + item.visitors, 0),
    [maghrebItems],
  );

  const isMaghrebSelected = selectedCountry === MAGHREB_FILTER_CODE;
  const selectedLabel = isMaghrebSelected
    ? labels.maghrebAll
    : selectedCountry
      ? getCountryDisplayName(selectedCountry, locale)
      : null;
  const selectedVisitors = isMaghrebSelected
    ? maghrebTotalVisitors
    : selectedCountry
      ? activeByCode.get(selectedCountry)?.visitors ?? 0
      : totalActiveVisitors;

  const countBadge = labels.activeCountriesCount.replace("{n}", String(activeCountries.length));

  const handleSelect = (code: string) => {
    setSearch("");
    setDropdownOpen(false);
    onCountryChange(code);
  };

  return (
    <section
      dir={isRtl ? "rtl" : "ltr"}
      aria-label={labels.title}
      className="surface-card rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5 text-[var(--card-foreground)] shadow-sm space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Globe2 className="h-4 w-4 text-[var(--gold)] shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--foreground)]">
              {labels.title}
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--muted)] px-2.5 py-0.5 text-xs font-medium text-[var(--foreground)]">
              <Users className="h-3 w-3 text-[var(--gold)]" aria-hidden="true" />
              <span>{countBadge}</span>
            </span>
          </div>
          <p className="text-xs text-[var(--muted-foreground)]">{labels.subtitle}</p>
        </div>

        {selectedCountry ? (
          <button
            type="button"
            onClick={() => handleSelect("")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] transition-colors hover:border-[var(--gold)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{labels.clearFilter}</span>
          </button>
        ) : null}
      </div>

      {/* Search + Visitor-count-sorted Country Dropdown */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onFocus={() => setDropdownOpen(true)}
            onChange={(e) => {
              setSearch(e.target.value);
              setDropdownOpen(true);
            }}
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

        <div ref={dropdownRef} className="relative">
          <button
            type="button"
            role="combobox"
            aria-label={labels.selectLabel}
            aria-expanded={dropdownOpen}
            aria-haspopup="listbox"
            onClick={() => setDropdownOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] outline-none transition-colors hover:border-[var(--gold)]/70 focus-visible:border-[var(--gold)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]/40 cursor-pointer"
          >
            <span className="flex min-w-0 items-center gap-2 truncate">
              {isMaghrebSelected ? (
                <Compass className="h-4 w-4 shrink-0 text-[var(--gold)]" aria-hidden="true" />
              ) : selectedCountry ? (
                <>
                  <MapPin className="h-4 w-4 shrink-0 text-[var(--gold)]" aria-hidden="true" />
                  <CountryCodeBadge code={selectedCountry} />
                </>
              ) : (
                <Globe2 className="h-4 w-4 shrink-0 text-[var(--gold)]" aria-hidden="true" />
              )}
              <span className="truncate font-medium">
                {selectedLabel || labels.allCountries}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="rounded-full bg-[var(--muted)] px-2 py-0.5 text-xs font-semibold text-[var(--foreground)]">
                {selectedVisitors}
              </span>
              <ChevronDown
                className={`h-4 w-4 text-[var(--muted-foreground)] transition-transform duration-150 ${
                  dropdownOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </span>
          </button>

          {dropdownOpen ? (
            <div
              role="listbox"
              aria-label={labels.selectLabel}
              className="absolute start-0 end-0 top-full z-40 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--card)] p-1.5 text-[var(--card-foreground)] shadow-xl"
            >
              {/* All countries */}
              <button
                type="button"
                role="option"
                data-country-code=""
                aria-selected={selectedCountry === ""}
                onClick={() => handleSelect("")}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-sm transition-colors cursor-pointer ${
                  selectedCountry === ""
                    ? "bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]"
                    : "text-[var(--foreground)] hover:bg-[var(--muted)]"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2 truncate">
                  <Globe2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{labels.allCountries}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      selectedCountry === ""
                        ? "bg-black/20 text-[var(--primary-foreground)]"
                        : "bg-[var(--muted)] text-[var(--foreground)]"
                    }`}
                  >
                    {totalActiveVisitors}
                  </span>
                  {selectedCountry === "" ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                </span>
              </button>

              {/* Maghreb (All 5) */}
              {!normalizedQuery ||
              labels.maghrebAll.toLowerCase().includes(normalizedQuery) ||
              "maghreb".includes(normalizedQuery) ? (
                <button
                  type="button"
                  role="option"
                  data-country-code={MAGHREB_FILTER_CODE}
                  aria-selected={isMaghrebSelected}
                  onClick={() => handleSelect(MAGHREB_FILTER_CODE)}
                  className={`mt-0.5 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-sm transition-colors cursor-pointer ${
                    isMaghrebSelected
                      ? "bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]"
                      : "text-[var(--foreground)] hover:bg-[var(--muted)]"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2 truncate">
                    <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{labels.maghrebAll}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        isMaghrebSelected
                          ? "bg-black/20 text-[var(--primary-foreground)]"
                          : "bg-[var(--muted)] text-[var(--gold)]"
                      }`}
                    >
                      {maghrebTotalVisitors}
                    </span>
                    {isMaghrebSelected ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                  </span>
                </button>
              ) : null}

              {/* Active countries ranked highest visitors -> least visitors */}
              {filteredActiveOptions.length > 0 ? (
                <div className="mt-2 border-t border-[var(--border)]/70 pt-1.5">
                  <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--gold)]">
                    {labels.countriesWithVisitors}
                  </div>
                  {filteredActiveOptions.map((item) => {
                    const isSelected = selectedCountry === item.code;
                    return (
                      <button
                        key={`ranked-${item.code}`}
                        type="button"
                        role="option"
                        data-country-code={item.code}
                        data-visitors={item.visitors}
                        aria-selected={isSelected}
                        onClick={() => handleSelect(item.code)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-start text-sm transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]"
                            : "text-[var(--foreground)] hover:bg-[var(--muted)]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2 truncate">
                          <MapPin
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isSelected ? "text-[var(--primary-foreground)]" : "text-[var(--gold)]"
                            }`}
                            aria-hidden="true"
                          />
                          <CountryCodeBadge code={item.code} active={isSelected} />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                              isSelected
                                ? "bg-black/20 text-[var(--primary-foreground)]"
                                : "bg-[var(--muted)] text-[var(--gold)]"
                            }`}
                          >
                            {item.visitors} {labels.visitorsShort}
                          </span>
                          {isSelected ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {/* Zero-visitor countries immediately after the least active country */}
              {filteredZeroOptions.length > 0 ? (
                <div className="mt-2 border-t border-[var(--border)]/70 pt-1.5">
                  <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                    {labels.zeroVisitorsGroup}
                  </div>
                  {filteredZeroOptions.map((item) => {
                    const isSelected = selectedCountry === item.code;
                    return (
                      <button
                        key={`zero-${item.code}`}
                        type="button"
                        role="option"
                        data-country-code={item.code}
                        data-visitors={0}
                        aria-selected={isSelected}
                        onClick={() => handleSelect(item.code)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-start text-sm transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]"
                            : "text-[var(--foreground)] hover:bg-[var(--muted)]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2 truncate">
                          <MapPin
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isSelected ? "text-[var(--primary-foreground)]" : "text-[var(--muted-foreground)]"
                            }`}
                            aria-hidden="true"
                          />
                          <CountryCodeBadge code={item.code} active={isSelected} muted={!isSelected} />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                              isSelected
                                ? "bg-black/20 text-[var(--primary-foreground)]"
                                : "bg-[var(--muted)]/60 text-[var(--muted-foreground)]"
                            }`}
                          >
                            0
                          </span>
                          {isSelected ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {filteredActiveOptions.length === 0 && filteredZeroOptions.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-[var(--muted-foreground)]">
                  {labels.noMatchingCountry}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Active filter indicator */}
      {selectedLabel ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--gold)]/45 bg-[var(--muted)] px-3.5 py-2 text-xs text-[var(--foreground)]">
          <div className="flex flex-wrap items-center gap-2 font-medium">
            <span>{labels.filteredBy}</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-2.5 py-0.5 font-semibold text-[var(--primary-foreground)]">
              {isMaghrebSelected ? (
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <>
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <CountryCodeBadge code={selectedCountry} active />
                </>
              )}
              <span>{selectedLabel}</span>
            </span>
            <span className="text-[var(--muted-foreground)]">
              ({selectedVisitors} {labels.visitorsShort})
            </span>
          </div>
        </div>
      ) : null}

      {/* Fast Maghreb Countries Filter (All 5 Maghreb countries, not only Algeria) */}
      <div className="space-y-2 border-t border-[var(--border)]/70 pt-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          <Compass className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
          <span>{labels.maghrebQuickFilter}</span>
        </div>
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label={labels.maghrebQuickFilter}
        >
          <button
            type="button"
            aria-pressed={isMaghrebSelected}
            onClick={() => handleSelect(isMaghrebSelected ? "" : MAGHREB_FILTER_CODE)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] ${
              isMaghrebSelected
                ? "border-transparent bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm"
                : "border-[var(--gold)]/45 bg-[var(--background)] text-[var(--foreground)] hover:border-[var(--gold)]"
            }`}
          >
            <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{labels.maghrebAll}</span>
            <span
              className={`rounded-full px-1.5 py-0.25 text-[11px] font-bold ${
                isMaghrebSelected
                  ? "bg-black/20 text-[var(--primary-foreground)]"
                  : "bg-[var(--muted)] text-[var(--foreground)]"
              }`}
            >
              {maghrebTotalVisitors}
            </span>
          </button>

          {maghrebItems.map((item) => {
            const isSelected = selectedCountry === item.code;
            return (
              <button
                key={`maghreb-${item.code}`}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleSelect(isSelected ? "" : item.code)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] ${
                  isSelected
                    ? "border-transparent bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm"
                    : "border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] hover:border-[var(--gold)]"
                }`}
              >
                <MapPin
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isSelected
                      ? "text-[var(--primary-foreground)]"
                      : item.visitors > 0
                        ? "text-[var(--gold)]"
                        : "text-[var(--muted-foreground)]"
                  }`}
                  aria-hidden="true"
                />
                <CountryCodeBadge code={item.code} active={isSelected} muted={!isSelected && item.visitors === 0} />
                <span>{item.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.25 text-[11px] font-bold ${
                    isSelected
                      ? "bg-black/20 text-[var(--primary-foreground)]"
                      : item.visitors > 0
                        ? "bg-[var(--muted)] text-[var(--foreground)]"
                        : "bg-[var(--muted)]/60 text-[var(--muted-foreground)]"
                  }`}
                >
                  {item.visitors}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Countries with visitors in this period (highest -> least) */}
      <div className="space-y-2 border-t border-[var(--border)]/70 pt-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          <Users className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
          <span>{labels.countriesWithVisitors}</span>
        </div>
        {activeCountries.length === 0 ? (
          <p className="text-xs text-[var(--muted-foreground)]">{labels.noCountryVisitorsYet}</p>
        ) : (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={labels.countriesWithVisitors}>
            <button
              type="button"
              aria-pressed={selectedCountry === ""}
              onClick={() => handleSelect("")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] ${
                selectedCountry === ""
                  ? "border-transparent bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm"
                  : "border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] hover:border-[var(--gold)]"
              }`}
            >
              <Globe2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
                  onClick={() => handleSelect(isSelected ? "" : row.countryCode)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] ${
                    isSelected
                      ? "border-transparent bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm"
                      : "border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] hover:border-[var(--gold)]"
                  }`}
                >
                  <MapPin
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isSelected ? "text-[var(--primary-foreground)]" : "text-[var(--gold)]"
                    }`}
                    aria-hidden="true"
                  />
                  <CountryCodeBadge code={row.countryCode} active={isSelected} />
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
