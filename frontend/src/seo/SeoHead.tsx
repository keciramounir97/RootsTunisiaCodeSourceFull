import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import seo from "../seo/seo-routes.json";
import { useTranslation } from "../context/TranslationContext";
import {
  SEO_DEFAULT_LOCALE,
  SEO_LOCALES,
  SEO_ORIGIN,
  absoluteUrl,
  findSeoRoute,
  isRtlLocale,
  splitLocaleFromPath,
} from "../seo/localeRouting";

type LocaleMap = Record<string, string>;

function pick(map: LocaleMap | undefined, locale: string): string {
  if (!map) return "";
  return map[locale] || map[SEO_DEFAULT_LOCALE] || Object.values(map)[0] || "";
}

function upsert(
  selector: string,
  create: () => HTMLElement,
  apply: (el: HTMLElement) => void,
) {
  let el = document.head.querySelector(selector) as HTMLElement | null;
  if (!el) {
    el = create();
    el.setAttribute("data-seo", "managed");
    document.head.appendChild(el);
  }
  apply(el);
}

export default function SeoHead() {
  const location = useLocation();
  const { locale: activeLocale } = useTranslation();
  const { locale: prefixLocale, path } = splitLocaleFromPath(location.pathname);
  const locale = prefixLocale || activeLocale || SEO_DEFAULT_LOCALE;
  const { route, canonical, noindex } = findSeoRoute(path);

  useEffect(() => {
    const hasRouteConfig = Boolean(route);
    const title = pick(route?.title as LocaleMap | undefined, locale) || seo.siteName;
    const description =
      pick(route?.description as LocaleMap | undefined, locale) || "";
    const canonicalHref = absoluteUrl(canonical, locale);
    const robots =
      noindex || !route
        ? "noindex,follow"
        : "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1";

    // Only manage title/description on configured routes; unconfigured routes (like /login) delegate to page <SEO />
    if (hasRouteConfig) {
      document.title = title;
      upsert('meta[name="description"]', () => {
        const m = document.createElement("meta");
        m.setAttribute("name", "description");
        return m;
      }, (el) => el.setAttribute("content", description));
    } else if (!document.title) {
      document.title = seo.siteName;
    }
    document.documentElement.lang = locale;
    document.documentElement.dir = isRtlLocale(locale) ? "rtl" : "ltr";

    upsert('meta[name="robots"]', () => {
      const m = document.createElement("meta");
      m.setAttribute("name", "robots");
      return m;
    }, (el) => el.setAttribute("content", robots));

    const siteVerification =
      (import.meta.env.VITE_GOOGLE_SITE_VERIFICATION as string | undefined)?.trim() || "";
    if (siteVerification) {
      upsert('meta[name="google-site-verification"]', () => {
        const m = document.createElement("meta");
        m.setAttribute("name", "google-site-verification");
        return m;
      }, (el) => el.setAttribute("content", siteVerification));
    }

    const bingVerification =
      (import.meta.env.VITE_BING_SITE_VERIFICATION as string | undefined)?.trim() || "";
    if (bingVerification) {
      upsert('meta[name="msvalidate.01"]', () => {
        const m = document.createElement("meta");
        m.setAttribute("name", "msvalidate.01");
        return m;
      }, (el) => el.setAttribute("content", bingVerification));
    }

    const geo = (seo as { geo?: { region?: string; placename?: string; position?: string; countryName?: string } }).geo;
    if (geo?.region) {
      upsert('meta[name="geo.region"]', () => {
        const m = document.createElement("meta");
        m.setAttribute("name", "geo.region");
        return m;
      }, (el) => el.setAttribute("content", geo.region!));
    }
    if (geo?.placename) {
      upsert('meta[name="geo.placename"]', () => {
        const m = document.createElement("meta");
        m.setAttribute("name", "geo.placename");
        return m;
      }, (el) => el.setAttribute("content", geo.placename!));
    }
    if (geo?.position) {
      upsert('meta[name="geo.position"]', () => {
        const m = document.createElement("meta");
        m.setAttribute("name", "geo.position");
        return m;
      }, (el) => el.setAttribute("content", geo.position!));
      upsert('meta[name="ICBM"]', () => {
        const m = document.createElement("meta");
        m.setAttribute("name", "ICBM");
        return m;
      }, (el) => el.setAttribute("content", geo.position!.replace(";", ", ")));
    }

    upsert('link[rel="canonical"]', () => {
      const l = document.createElement("link");
      l.setAttribute("rel", "canonical");
      return l;
    }, (el) => el.setAttribute("href", canonicalHref));

    upsert('link[rel="alternate"][type="text/plain"]', () => {
      const l = document.createElement("link");
      l.setAttribute("rel", "alternate");
      l.setAttribute("type", "text/plain");
      l.setAttribute("title", "LLM summary");
      return l;
    }, (el) => el.setAttribute("href", `${SEO_ORIGIN}/llms.txt`));

    document.head
      .querySelectorAll('link[rel="alternate"][data-seo="managed"]')
      .forEach((n) => n.remove());
    for (const loc of SEO_LOCALES) {
      const link = document.createElement("link");
      link.setAttribute("rel", "alternate");
      link.setAttribute("hreflang", loc);
      link.setAttribute("href", absoluteUrl(canonical, loc));
      link.setAttribute("data-seo", "managed");
      document.head.appendChild(link);
    }
    const xDefault = document.createElement("link");
    xDefault.setAttribute("rel", "alternate");
    xDefault.setAttribute("hreflang", "x-default");
    xDefault.setAttribute("href", absoluteUrl(canonical, SEO_DEFAULT_LOCALE));
    xDefault.setAttribute("data-seo", "managed");
    document.head.appendChild(xDefault);

    const ogImageAbs = `${SEO_ORIGIN}${seo.ogImage || "/og-image.png"}`;
    if (hasRouteConfig) {
      const og = [
        ["og:title", title],
        ["og:description", description],
        ["og:url", canonicalHref],
        ["og:type", path === "/" ? "website" : "article"],
        ["og:site_name", seo.siteName],
        ["og:image", ogImageAbs],
        ["og:locale", locale],
      ];
      for (const [property, content] of og) {
        upsert(`meta[property="${property}"]`, () => {
          const m = document.createElement("meta");
          m.setAttribute("property", property);
          return m;
        }, (el) => el.setAttribute("content", content));
      }
      const twitter = [
        ["twitter:card", "summary_large_image"],
        ["twitter:title", title],
        ["twitter:description", description],
        ["twitter:image", ogImageAbs],
      ];
      for (const [name, content] of twitter) {
        upsert(`meta[name="${name}"]`, () => {
          const m = document.createElement("meta");
          m.setAttribute("name", name);
          return m;
        }, (el) => el.setAttribute("content", content));
      }
    }

    const countryName = geo?.countryName || geo?.placename || "";
    const orgCfg = seo.organization as {
      email?: string;
      logo?: string;
      sameAs?: string[];
      alternateName?: string[];
    };
    const orgNode = {
      "@type": "Organization",
      "@id": `${SEO_ORIGIN}/#organization`,
      name: seo.siteName,
      alternateName: orgCfg?.alternateName,
      url: `${SEO_ORIGIN}/`,
      logo: `${SEO_ORIGIN}${orgCfg?.logo || "/logo.svg"}`,
      email: orgCfg?.email,
      sameAs: orgCfg?.sameAs?.length ? orgCfg.sameAs : undefined,
      areaServed: geo?.region
        ? { "@type": "Country", name: countryName, identifier: geo.region }
        : undefined,
      knowsAbout: [
        "Genealogy",
        "Family history",
        "Archives",
        "Civil registers",
        `${countryName} history`,
      ],
    };
    const siteNode = {
      "@type": "WebSite",
      "@id": `${SEO_ORIGIN}/#website`,
      name: seo.siteName,
      url: `${SEO_ORIGIN}/`,
      inLanguage: SEO_LOCALES,
      publisher: { "@id": `${SEO_ORIGIN}/#organization` },
    };
    const jsonLd =
      path === "/"
        ? {
            "@context": "https://schema.org",
            "@graph": [
              orgNode,
              siteNode,
              ...(geo?.position
                ? [
                    {
                      "@type": "Place",
                      name: countryName || geo.placename,
                      geo: {
                        "@type": "GeoCoordinates",
                        latitude: Number(String(geo.position).split(";")[0]),
                        longitude: Number(String(geo.position).split(";")[1]),
                      },
                      address: {
                        "@type": "PostalAddress",
                        addressCountry: geo.region,
                      },
                    },
                  ]
                : []),
            ],
          }
        : {
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": route?.schemaType || "WebPage",
                "@id": `${canonicalHref}#webpage`,
                name: title,
                description,
                url: canonicalHref,
                inLanguage: locale,
                isPartOf: { "@id": `${SEO_ORIGIN}/#website` },
                publisher: { "@id": `${SEO_ORIGIN}/#organization` },
              },
              orgNode,
              siteNode,
            ],
          };

    upsert('script[type="application/ld+json"][data-seo="managed"]', () => {
      const s = document.createElement("script");
      s.setAttribute("type", "application/ld+json");
      return s;
    }, (el) => {
      el.textContent = JSON.stringify(jsonLd);
    });
  }, [canonical, locale, noindex, path, route]);

  return null;
}
