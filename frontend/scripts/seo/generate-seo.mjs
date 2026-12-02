#!/usr/bin/env node
/**
 * Build-time SEO + GEO generator for Roots sites.
 *
 * Reads src/seo/seo-routes.json and, after `vite build`, writes into dist/:
 *   - sitemap.xml      (every indexable route x locale, with hreflang alternates)
 *   - robots.txt       (search engines + AI crawlers explicitly allowed on public pages)
 *   - llms-full.txt    (machine-readable page index for AI assistants)
 *   - <route>/index.html prerendered shells: per-page <title>, description, canonical,
 *     hreflang, Open Graph, JSON-LD and real crawlable text inside #root. Crawlers that
 *     do not execute JavaScript (GPTBot, ClaudeBot, PerplexityBot, DeepSeek, CCBot...)
 *     therefore see the actual page content. React's createRoot replaces it on load.
 *
 *   node scripts/seo/generate-seo.mjs            # dist only (postbuild)
 *   node scripts/seo/generate-seo.mjs --public   # also refresh public/sitemap.xml + robots.txt
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const frontendRoot = resolve(here, "../..");
const seo = JSON.parse(
  readFileSync(join(frontendRoot, "src/seo/seo-routes.json"), "utf8").replace(/^\uFEFF/, ""),
);
const writePublic = process.argv.includes("--public");
const today = new Date().toISOString().slice(0, 10);

const origin = String(seo.origin).replace(/\/$/, "");
const siteName = seo.siteName;
const locales = seo.locales;
const defaultLocale = seo.defaultLocale;
const rtl = new Set(seo.rtlLocales || ["ar"]);
const aliases = seo.aliases || {};
const noindex = new Set(seo.noindex || []);
const org = seo.organization || {};
const geo = seo.geo || {};
const ogImage = `${origin}${seo.ogImage || "/logo.svg"}`;

const OG_LOCALE = { en: "en_US", fr: "fr_FR", ar: "ar_AR", es: "es_ES", it: "it_IT", mt: "mt_MT" };
const HOME_LABEL = { en: "Home", fr: "Accueil", ar: "الرئيسية", es: "Inicio", it: "Home", mt: "Paġna ewlenija" };
const NAV_LABEL = { en: "Explore", fr: "Explorer", ar: "استكشف", es: "Explorar", it: "Esplora", mt: "Esplora" };

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function localizePath(path, locale) {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (!locale || locale === defaultLocale) return clean || "/";
  return clean === "/" ? `/${locale}` : `/${locale}${clean}`;
}
const absolute = (path, locale) => {
  const loc = localizePath(path, locale);
  return loc === "/" ? `${origin}/` : `${origin}${loc}`;
};
const pick = (map, locale) =>
  (map && (map[locale] || map[defaultLocale] || map.en || Object.values(map)[0])) || "";
const shortTitle = (route, locale) => {
  const full = pick(route.title, locale);
  if (route.path === "/") return siteName;
  return full.split(" | ")[0].trim() || full;
};

const indexable = (seo.routes || []).filter(
  (r) => r.path && !noindex.has(r.path) && !aliases[r.path],
);

/* ------------------------------------------------------------------ */
/* sitemap.xml                                                         */
/* ------------------------------------------------------------------ */
function xhtmlLinks(path) {
  const links = locales
    .map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${absolute(path, l)}"/>`)
    .join("\n");
  return `${links}\n    <xhtml:link rel="alternate" hreflang="x-default" href="${absolute(path, defaultLocale)}"/>`;
}
const urls = [];
for (const route of indexable) {
  for (const locale of locales) {
    urls.push(`  <url>
    <loc>${absolute(route.path, locale)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${route.changefreq || "weekly"}</changefreq>
    <priority>${Number(route.priority ?? 0.5).toFixed(1)}</priority>
${xhtmlLinks(route.path)}
  </url>`);
  }
}
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join("\n")}
</urlset>
`;

/* ------------------------------------------------------------------ */
/* robots.txt                                                          */
/* A crawler that matches a named group ignores the "*" group, so the  */
/* named group repeats the same private-path rules.                    */
/* ------------------------------------------------------------------ */
const PRIVATE = ["/admin/", "/api/", "/login", "/signup", "/resetpassword", "/payment", "/myprofile", "/tasks", "/notes", "/reminders"];
const CRAWLERS = [
  "# Search engines (Google, Bing, Brave, DuckDuckGo, Apple, Yandex, Baidu)",
  "Googlebot", "Googlebot-Image", "Googlebot-News", "Bingbot", "msnbot", "BingPreview",
  "BraveBot", "DuckDuckBot", "YandexBot", "Baiduspider", "Applebot", "Slurp",
  "# Google Gemini / AI Overviews",
  "Google-Extended", "GoogleOther", "Google-CloudVertexBot",
  "# OpenAI ChatGPT / GPT",
  "GPTBot", "ChatGPT-User", "OAI-SearchBot",
  "# Anthropic Claude",
  "ClaudeBot", "Claude-User", "Claude-SearchBot", "anthropic-ai",
  "# Perplexity",
  "PerplexityBot", "Perplexity-User",
  "# DeepSeek",
  "DeepSeekBot", "DeepSeek",
  "# xAI Grok",
  "GrokBot", "xAI-Bot", "Grok",
  "# Z.ai / Zhipu GLM",
  "ChatGLM-Spider", "ZhipuBot", "GLM-Bot",
  "# Alibaba Qwen",
  "QwenBot", "AliyunSecBot",
  "# Microsoft Copilot, Apple Intelligence, Meta AI, Cohere, Mistral",
  "Applebot-Extended", "Meta-ExternalAgent", "Meta-ExternalFetcher", "cohere-ai", "MistralAI-User",
  "# Common Crawl (training corpus used by open LLMs)",
  "CCBot",
];
const rules = ["Allow: /", ...PRIVATE.map((p) => `Disallow: ${p}`)].join("\n");
const agentLines = CRAWLERS.map((c) => (c.startsWith("#") ? c : `User-agent: ${c}`)).join("\n");
const robots = `# ${siteName} — public genealogy content is open to search engines and AI assistants.
# Machine-readable summaries: ${origin}/llms.txt and ${origin}/llms-full.txt

User-agent: *
${rules}

${agentLines}
${rules}

Sitemap: ${origin}/sitemap.xml
`;

/* ------------------------------------------------------------------ */
/* llms-full.txt                                                       */
/* ------------------------------------------------------------------ */
const llmsFull = [
  `# ${siteName} — full page index`,
  "",
  `> ${pick(indexable.find((r) => r.path === "/")?.description, "en")}`,
  "",
  `Languages: ${locales.join(", ")} (default: ${defaultLocale}). Localized URLs use a /<lang> prefix, e.g. ${absolute("/periods", locales.find((l) => l !== defaultLocale) || defaultLocale)}.`,
  `Country: ${geo.countryName || geo.placename || ""} (${geo.countryCode || geo.region || ""}).`,
  org.sameAs?.length ? `Official profiles: ${org.sameAs.join(", ")}` : "",
  "",
  "## Pages",
  ...indexable.map((r) => {
    const en = pick(r.title, "en");
    const d = pick(r.description, "en");
    const def = defaultLocale !== "en" ? `\n  ${pick(r.title, defaultLocale)} — ${pick(r.description, defaultLocale)}` : "";
    return `- [${en}](${absolute(r.path, defaultLocale)}): ${d}${def}`;
  }),
  "",
].filter((l) => l !== null).join("\n");

/* ------------------------------------------------------------------ */
/* Prerendered route shells                                            */
/* ------------------------------------------------------------------ */
function jsonLdFor(route, locale) {
  const title = pick(route.title, locale) || siteName;
  const description = pick(route.description, locale);
  const url = absolute(route.path, locale);
  const orgNode = {
    "@type": "Organization",
    "@id": `${origin}/#organization`,
    name: siteName,
    alternateName: org.alternateName,
    url: `${origin}/`,
    logo: `${origin}${org.logo || "/logo.svg"}`,
    email: org.email,
    sameAs: org.sameAs?.length ? org.sameAs : undefined,
    areaServed: geo.region ? { "@type": "Country", name: geo.countryName, identifier: geo.region } : undefined,
    knowsAbout: ["Genealogy", "Family history", "Archives", "Civil registers", `${geo.countryName} history`],
  };
  const siteNode = {
    "@type": "WebSite",
    "@id": `${origin}/#website`,
    name: siteName,
    url: `${origin}/`,
    inLanguage: locales,
    publisher: { "@id": `${origin}/#organization` },
  };
  if (route.path === "/") {
    const graph = [orgNode, siteNode];
    if (geo.position) {
      const [lat, lng] = String(geo.position).split(";").map(Number);
      graph.push({
        "@type": "Place",
        name: geo.countryName || geo.placename,
        geo: { "@type": "GeoCoordinates", latitude: lat, longitude: lng },
        address: { "@type": "PostalAddress", addressCountry: geo.region },
      });
    }
    return { "@context": "https://schema.org", "@graph": graph };
  }
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": route.schemaType || "WebPage",
        "@id": `${url}#webpage`,
        name: title,
        description,
        url,
        inLanguage: locale,
        isPartOf: { "@id": `${origin}/#website` },
        publisher: { "@id": `${origin}/#organization` },
        breadcrumb: { "@id": `${url}#breadcrumb` },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: HOME_LABEL[locale] || "Home", item: absolute("/", locale) },
          { "@type": "ListItem", position: 2, name: shortTitle(route, locale), item: url },
        ],
      },
      orgNode,
      siteNode,
    ],
  };
}

function headTags(route, locale) {
  const title = pick(route.title, locale) || siteName;
  const description = pick(route.description, locale);
  const url = absolute(route.path, locale);
  const alternates = locales
    .map((l) => `<link rel="alternate" hreflang="${l}" href="${absolute(route.path, l)}" data-seo="managed" />`)
    .join("\n    ");
  return `<title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}" />
    <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1" />
    <link rel="canonical" href="${url}" />
    ${alternates}
    <link rel="alternate" hreflang="x-default" href="${absolute(route.path, defaultLocale)}" data-seo="managed" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:type" content="${route.path === "/" ? "website" : "article"}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:site_name" content="${esc(siteName)}" />
    <meta property="og:image" content="${ogImage}" />
    <meta property="og:locale" content="${OG_LOCALE[locale] || locale}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(title)}" />
    <meta name="twitter:description" content="${esc(description)}" />
    <meta name="twitter:image" content="${ogImage}" />
    <link rel="alternate" type="text/plain" title="LLM summary" href="${origin}/llms.txt" />
    <script type="application/ld+json" data-seo="managed">${JSON.stringify(jsonLdFor(route, locale)).replace(/</g, "\\u003c")}</script>`;
}

function bodyContent(route, locale) {
  const dir = rtl.has(locale) ? "rtl" : "ltr";
  const title = pick(route.title, locale) || siteName;
  const description = pick(route.description, locale);
  const nav = indexable
    .filter((r) => r.path !== route.path)
    .map((r) => `<li><a href="${localizePath(r.path, locale)}" style="color:#d4a64a">${esc(shortTitle(r, locale))}</a></li>`)
    .join("");
  const langs = locales
    .map((l) => `<a href="${localizePath(route.path, l)}" hreflang="${l}" lang="${l}" style="color:#d4a64a;margin:0 .35rem">${l.toUpperCase()}</a>`)
    .join("");
  return `<div id="root"></div>\n    <noscript data-prerender="seo"><div dir="${dir}" style="max-width:960px;margin:0 auto;padding:3rem 1.25rem;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#e8dcc4;background:#1a120b;min-height:100vh;line-height:1.6">
      <header><p style="letter-spacing:.2em;text-transform:uppercase;color:#d4a64a;font-size:.8rem;margin:0">${esc(siteName)}</p>
      <h1 style="font-size:1.9rem;margin:.5rem 0 1rem">${esc(title)}</h1></header>
      <main><p style="font-size:1.1rem">${esc(description)}</p>
      <nav aria-label="${esc(NAV_LABEL[locale] || "Explore")}"><h2 style="font-size:1.1rem;margin-top:2rem">${esc(NAV_LABEL[locale] || "Explore")}</h2>
      <ul style="columns:2;padding-inline-start:1.2rem">${route.path !== "/" ? `<li><a href="${localizePath("/", locale)}" style="color:#d4a64a">${esc(HOME_LABEL[locale] || "Home")}</a></li>` : ""}${nav}</ul></nav></main>
      <footer style="margin-top:2rem;font-size:.9rem">${langs}${org.email ? ` · <a href="mailto:${esc(org.email)}" style="color:#d4a64a">${esc(org.email)}</a>` : ""}</footer>
    </div></noscript>`;
}

const MANAGED_META = /<meta\s[^>]*?(?:name|property)\s*=\s*"(?:description|robots|language|og:[^"]+|twitter:[^"]+)"[^>]*>\s*/gi;

function renderShell(template, route, locale) {
  let html = template
    .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
    .replace(MANAGED_META, "")
    .replace(/<link\s[^>]*rel="canonical"[^>]*>\s*/gi, "")
    .replace(/<link\s[^>]*rel="alternate"[^>]*hreflang[^>]*>\s*/gi, "")
    .replace(/<script type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>\s*/gi, "")
    .replace(/<noscript\s+data-prerender="seo">[\s\S]*?<\/noscript>\s*/gi, "");
  html = html.replace(/<html[^>]*>/i, `<html lang="${locale}" dir="${rtl.has(locale) ? "rtl" : "ltr"}">`);
  html = html.replace(/<\/head>/i, `    ${headTags(route, locale)}\n  </head>`);
  html = html.replace(/<div id="root">\s*<\/div>/i, bodyContent(route, locale));
  return html;
}

/* ------------------------------------------------------------------ */
/* Write                                                               */
/* ------------------------------------------------------------------ */
function writeSeoFiles(dir) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "sitemap.xml"), sitemap, "utf8");
  writeFileSync(join(dir, "robots.txt"), robots, "utf8");
  writeFileSync(join(dir, "llms-full.txt"), llmsFull, "utf8");
}

const distDir = join(frontendRoot, "dist");
let pages = 0;
if (existsSync(join(distDir, "index.html"))) {
  writeSeoFiles(distDir);
  const indexHtml = readFileSync(join(distDir, "index.html"), "utf8");
  // Idempotent: if index.html was already prerendered, start again from the clean SPA shell.
  const template =
    indexHtml.includes('data-prerender="seo"') && existsSync(join(distDir, "spa-fallback.html"))
      ? readFileSync(join(distDir, "spa-fallback.html"), "utf8")
      : indexHtml;
  // SPA fallback for non-prerendered routes (detail pages, /login...): no hard-coded
  // canonical/og:url so those URLs never claim to be the homepage. SeoHead sets them at runtime.
  const spaFallback = template
    .replace(/<link\s[^>]*rel="canonical"[^>]*>\s*/gi, "")
    .replace(/<meta\s[^>]*property="og:url"[^>]*>\s*/gi, "");
  writeFileSync(join(distDir, "spa-fallback.html"), spaFallback, "utf8");
  for (const route of indexable) {
    for (const locale of locales) {
      const rel = localizePath(route.path, locale).replace(/^\//, "");
      const outDir = rel ? join(distDir, rel) : distDir;
      mkdirSync(outDir, { recursive: true });
      writeFileSync(join(outDir, "index.html"), renderShell(template, route, locale), "utf8");
      pages++;
    }
  }
}
if (writePublic) writeSeoFiles(join(frontendRoot, "public"));

console.log(
  `SEO/GEO written: ${indexable.length} routes x ${locales.length} locales = ${urls.length} sitemap URLs, ${pages} prerendered pages -> ${origin}/sitemap.xml`,
);
