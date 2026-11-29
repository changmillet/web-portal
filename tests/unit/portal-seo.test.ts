import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import robots from "@/app/robots";
import { portalMetadata } from "@/app/root-document";
import sitemap from "@/app/sitemap";
import {
  localizedExampleField,
  tiangongRepresentativeProcessExamples,
} from "@/features/catalog/database-guide-examples";
import { functionalLinkRel } from "@/lib/catalog-crawl-policy";
import { BROWSER_FALLBACK_LOCALE, resolveEntryLocale } from "@/i18n/preference";
import { localePath, locales } from "@/i18n/routing";
import {
  absolutePortalUrl,
  databaseGuideJsonLd,
  defaultLanguagePath,
  localizedMetadata,
  portalWebsiteJsonLd,
  publicIndexingEnabled,
  publicSiteUrl,
  siteVerificationMetadata,
  tiangongOrganizationSameAs,
} from "@/lib/seo";
import { siteMessages } from "@/sites/messages";
import { dictionaries } from "../../.storybook/fixtures";

const siteOrigin = "https://portal.example";

const metadata = (overrides: Partial<Parameters<typeof localizedMetadata>[0]> = {}) =>
  localizedMetadata({
    description: "Portal SEO fixture",
    locale: "zh-CN",
    title: "Portal SEO fixture",
    ...overrides,
  });

/** Locale and content path of one sitemap URL, so reciprocity can be checked without guessing. */
function entryCoordinates(url: string): { locale: string; path: string } {
  const [locale = "", ...rest] = new URL(url).pathname.replace(/^\//u, "").split("/");
  return { locale, path: rest.join("/") };
}

describe("public indexing gate", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("opens only for the explicit enabled value and stays closed when unset", () => {
    expect(publicIndexingEnabled({})).toBe(false);
    expect(publicIndexingEnabled({ PORTAL_PUBLIC_INDEXING: "disabled" })).toBe(false);
    expect(publicIndexingEnabled({ PORTAL_PUBLIC_INDEXING: "true" })).toBe(false);
    expect(publicIndexingEnabled({ PORTAL_PUBLIC_INDEXING: "enabled" })).toBe(true);
  });

  it("drives page robots metadata and robots.txt from the same switch", () => {
    vi.stubEnv("SITE_URL", siteOrigin);
    vi.stubEnv("PORTAL_PUBLIC_INDEXING", "disabled");

    expect(metadata({ locale: "en" }).robots).toEqual({ follow: true, index: false });
    expect(robots().rules).toEqual({ disallow: "/", userAgent: "*" });

    vi.stubEnv("PORTAL_PUBLIC_INDEXING", "enabled");

    expect(metadata({ locale: "en" }).robots).toEqual({ follow: true, index: true });
    const open = robots();
    expect(Array.isArray(open.rules)).toBe(true);
    expect(open.sitemap).toHaveLength(3);
  });

  it("lets the global gate win over an explicit index:true", () => {
    vi.stubEnv("PORTAL_PUBLIC_INDEXING", "disabled");
    expect(metadata({ index: true }).robots).toEqual({ follow: true, index: false });

    vi.stubEnv("PORTAL_PUBLIC_INDEXING", "enabled");
    expect(metadata({ index: true }).robots).toEqual({ follow: true, index: true });
  });

  it("still honours an explicit opt-out and follow override", () => {
    vi.stubEnv("PORTAL_PUBLIC_INDEXING", "enabled");
    expect(metadata({ index: false }).robots).toEqual({ follow: true, index: false });

    vi.stubEnv("PORTAL_PUBLIC_INDEXING", "disabled");
    expect(metadata({ index: false }).robots).toEqual({ follow: true, index: false });

    vi.stubEnv("PORTAL_PUBLIC_INDEXING", "enabled");
    expect(metadata({ follow: false }).robots).toEqual({ follow: false, index: true });
  });
});

describe("public functional crawl policy", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("allows crawlers to read noindex without publishing functional pages in the sitemap", () => {
    vi.stubEnv("SITE_URL", siteOrigin);
    vi.stubEnv("PORTAL_PUBLIC_INDEXING", "enabled");
    const rules = robots().rules;
    expect(rules).toEqual([{ userAgent: "*", allow: "/", disallow: ["/r0-compat/"] }]);
    for (const locale of locales) {
      for (const path of ["search", "compare", "collections"]) {
        expect(metadata({ locale, path, index: false }).robots).toMatchObject({ index: false });
        expect(
          sitemap().some((entry) => new URL(entry.url).pathname === `/${locale}/${path}`),
        ).toBe(false);
        expect(functionalLinkRel(`/${locale}/${path}?v=1`)).toBe("nofollow");
      }
    }
  });

  it("preserves relationship tokens and handles query, fragment and object links", () => {
    expect(functionalLinkRel("/en/search?q=steel", "noopener noreferrer")).toBe(
      "noopener noreferrer nofollow",
    );
    expect(functionalLinkRel("/de/compare/", "nofollow")).toBe("nofollow");
    expect(functionalLinkRel("/fr/collections#local", "NOFOLLOW")).toBe("NOFOLLOW");
    expect(functionalLinkRel({ pathname: "/zh-CN/search", query: { geo: "cn" } })).toBe("nofollow");
  });

  it("leaves indexable destinations, unknown routes and external links discoverable", () => {
    for (const href of [
      "/en",
      "/en/lca-database",
      "/en/browse/process",
      "/en/process/id@01.00.000",
      "/en/flow/id@01.00.000/versions",
      "/en/searching",
      "/en/search/unknown",
      "/unknown/search",
      "https://example.com/en/search?q=steel",
      "//example.com/en/search",
      "#search",
    ]) {
      expect(functionalLinkRel(href)).toBeUndefined();
      expect(functionalLinkRel(href, "noopener")).toBe("noopener");
    }
    expect(
      functionalLinkRel({ protocol: "https:", hostname: "example.com", pathname: "/en/search" }),
    ).toBeUndefined();
  });
});

describe("canonical and alternate links", () => {
  it.each([
    ["zh-CN", "天工 LCA"],
    ["en", "TianGong LCA"],
    ["de", "TianGong LCA"],
    ["fr", "TianGong LCA"],
  ] as const)(
    "keeps the %s page title independent of a different-language root template",
    (locale, brand) => {
      expect(metadata({ locale }).title).toEqual({ absolute: `Portal SEO fixture · ${brand}` });
    },
  );

  it("aligns x-default with the unheaded root fallback language on the same content", () => {
    const deep = metadata({ locale: "en", path: "browse/flow" });
    const languages = deep.alternates?.languages ?? {};

    expect(resolveEntryLocale("", "")).toBe(BROWSER_FALLBACK_LOCALE);
    expect(deep.alternates?.canonical).toBe("/en/browse/flow");
    expect(languages["x-default"]).toBe(`/${BROWSER_FALLBACK_LOCALE}/browse/flow`);
    expect(languages["zh-CN"]).toBe("/zh-CN/browse/flow");
    expect(languages.en).toBe("/en/browse/flow");
    expect(languages.de).toBe("/de/browse/flow");
    expect(languages.fr).toBe("/fr/browse/flow");
  });

  it("never advertises the redirecting root as the fallback-language page", () => {
    expect(defaultLanguagePath("")).toBe(`/${BROWSER_FALLBACK_LOCALE}`);

    const home = metadata({ locale: "zh-CN" });
    expect(home.alternates?.canonical).toBe("/zh-CN");
    expect(home.alternates?.languages?.["x-default"]).toBe(`/${BROWSER_FALLBACK_LOCALE}`);
    expect(Object.values(home.alternates?.languages ?? {})).not.toContain("/");
  });

  it("supports custom canonical consolidation and narrowed or omitted alternate clusters", () => {
    const narrowed = metadata({
      locale: "zh-CN",
      path: "process/1111@01.00.000",
      alternateLocales: ["zh-CN", "en"],
    });
    expect(narrowed.alternates?.canonical).toBe("/zh-CN/process/1111@01.00.000");
    expect(narrowed.alternates?.languages).toEqual({
      "zh-CN": "/zh-CN/process/1111@01.00.000",
      en: "/en/process/1111@01.00.000",
      "x-default": "/en/process/1111@01.00.000",
    });

    const consolidated = metadata({
      locale: "de",
      path: "process/1111@01.00.000",
      canonical: "/en/process/1111@01.00.000",
      alternateLocales: null,
    });
    expect(consolidated.alternates?.canonical).toBe("/en/process/1111@01.00.000");
    expect(consolidated.alternates?.languages).toBeUndefined();
  });

  it("keeps the share image and OpenGraph locale on every page", () => {
    const page = metadata({ locale: "de", path: "methodology" });
    expect(page.openGraph?.images).toHaveLength(1);
    expect(page.openGraph?.locale).toBe("de_DE");
    expect(page.openGraph?.description).toBe("Portal SEO fixture");
  });
});

describe("base sitemap", () => {
  beforeEach(() => {
    vi.stubEnv("SITE_URL", siteOrigin);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("lists every language version of every path exactly once, without redirects", () => {
    const entries = sitemap();
    const urls = entries.map((entry) => entry.url);

    expect(entries).toHaveLength(8 * locales.length);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls.some((url) => url.endsWith("/browse/source"))).toBe(false);
    expect(urls).not.toContain(`${siteOrigin}/`);
    for (const locale of locales) expect(urls).toContain(`${siteOrigin}${localePath(locale)}`);
  });

  it("gives every entry reciprocal alternates and a same-content x-default", () => {
    const entries = sitemap();
    const urlToEntry = new Map(entries.map((entry) => [entry.url, entry]));

    for (const entry of entries) {
      const { locale, path } = entryCoordinates(entry.url);
      const languages: Record<string, string | undefined> = { ...entry.alternates?.languages };

      for (const candidate of locales) {
        const alternate = languages[candidate];
        expect(alternate).toBe(`${siteOrigin}${localePath(candidate, path)}`);

        const counterpart = urlToEntry.get(alternate ?? "");
        expect(counterpart).toBeDefined();
        const counterpartLanguages: Record<string, string | undefined> = {
          ...counterpart?.alternates?.languages,
        };
        expect(counterpartLanguages[locale]).toBe(entry.url);
      }

      expect(languages["x-default"]).toBe(`${siteOrigin}${defaultLanguagePath(path)}`);
      expect(urlToEntry.has(languages["x-default"] ?? "")).toBe(true);
    }
  });

  it("keeps the browse paths on the daily/0.7 schedule and other pages monthly", () => {
    const entries = sitemap();
    const browse = entries.find((entry) => entry.url === `${siteOrigin}/en/browse/process`);
    const team = entries.find((entry) => entry.url === `${siteOrigin}/en/team`);

    expect(browse?.changeFrequency).toBe("daily");
    expect(browse?.priority).toBe(0.7);
    expect(team?.changeFrequency).toBe("monthly");
    expect(team?.priority).toBe(0.5);
  });
});

describe("public origin guidance", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("publishes the canonical www origin in production metadata and sitemaps", () => {
    vi.stubEnv("SITE_URL", "https://www.tiangong.earth");
    vi.stubEnv("PORTAL_PUBLIC_INDEXING", "enabled");

    const entries = sitemap();
    expect(entries).not.toHaveLength(0);
    for (const entry of entries) {
      expect(entry.url.startsWith("https://www.tiangong.earth/")).toBe(true);
      for (const alternate of Object.values(entry.alternates?.languages ?? {})) {
        expect(String(alternate).startsWith("https://www.tiangong.earth/")).toBe(true);
      }
    }

    expect(absolutePortalUrl("/zh-CN")).toBe("https://www.tiangong.earth/zh-CN");
    expect(robots().sitemap?.[0]).toBe("https://www.tiangong.earth/sitemap.xml");
  });

  it("keeps the loopback fixture origin usable for local and CI runs", () => {
    vi.stubEnv("SITE_URL", "http://localhost:3000");

    expect(sitemap()[0]?.url.startsWith("http://localhost:3000/")).toBe(true);
    expect(absolutePortalUrl("/en")).toBe("http://localhost:3000/en");
    vi.stubEnv("PORTAL_PUBLIC_INDEXING", "disabled");
    expect(robots().rules).toEqual({ disallow: "/", userAgent: "*" });
  });
});

describe("public origin contract", () => {
  it("accepts the canonical origin and strips any path", () => {
    expect(publicSiteUrl({ SITE_URL: "https://www.tiangong.earth" }).origin).toBe(
      "https://www.tiangong.earth",
    );
    expect(publicSiteUrl({ SITE_URL: "https://www.tiangong.earth/portal" }).origin).toBe(
      "https://www.tiangong.earth",
    );
  });

  it("fails closed in production when the public origin is missing or unusable", () => {
    for (const env of [
      { NODE_ENV: "production" },
      { NODE_ENV: "production", SITE_URL: "   " },
      { NODE_ENV: "production", SITE_URL: "not-a-url" },
      { NODE_ENV: "production", SITE_URL: "ftp://www.tiangong.earth" },
      { NODE_ENV: "production", SITE_URL: "https://user:secret@www.tiangong.earth" },
    ]) {
      expect(() => publicSiteUrl(env)).toThrow(/SITE_URL/u);
    }
  });

  it("keeps explicit loopback fixtures usable for local and CI runs", () => {
    expect(publicSiteUrl({ SITE_URL: "http://127.0.0.1:4317" }).origin).toBe(
      "http://127.0.0.1:4317",
    );
    expect(publicSiteUrl({}).origin).toBe("http://localhost:3000");
    // The fixture-backed E2E lane builds with NODE_ENV=production against its own host.
    expect(
      publicSiteUrl({ NODE_ENV: "production", SITE_URL: "http://127.0.0.1:4317" }).origin,
    ).toBe("http://127.0.0.1:4317");
  });
});

describe("provider verification marker", () => {
  it("publishes the configured code verbatim and nothing when unset", () => {
    expect(siteVerificationMetadata({ BAIDU_SITE_VERIFICATION: "codeva-public-code" })).toEqual({
      verification: { other: { "baidu-site-verification": "codeva-public-code" } },
    });
    expect(siteVerificationMetadata({})).toEqual({});
    expect(siteVerificationMetadata({ BAIDU_SITE_VERIFICATION: "   " })).toEqual({});
    expect("verification" in siteVerificationMetadata({ BAIDU_SITE_VERIFICATION: "" })).toBe(false);
  });
});

describe("root document metadata and brand naming alignment", () => {
  it("publishes Baidu pc,mobile adaptation metadata and aligned TianGong siteName", () => {
    expect(portalMetadata.other).toMatchObject({ "applicable-device": "pc,mobile" });
    expect(portalMetadata.openGraph?.siteName).toBe("天工 LCA");
    expect(portalMetadata.title).toMatchObject({ template: "%s · 天工 LCA" });
  });

  it("avoids unspaced TianGongLCA or 天工LCA brand strings across all four dictionaries", () => {
    const unspaced = /TianGongLCA|TiangongLCA|天工LCA/u;
    for (const locale of locales) {
      const serialized = JSON.stringify(dictionaries[locale]);
      expect(serialized, `unspaced brand string in ${locale}`).not.toMatch(unspaced);
    }
  });
});

describe("shared Organization entity and website JSON-LD", () => {
  beforeEach(() => {
    vi.stubEnv("SITE_URL", "https://www.tiangong.earth");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("publishes the shared TianGong Organization @id, sameAs links, and WebSite publisher", () => {
    const ld = portalWebsiteJsonLd("tiangong");
    expect(ld["@context"]).toBe("https://schema.org");
    expect(ld["@graph"]).toHaveLength(2);
    expect(ld["@graph"][0]).toEqual({
      "@type": "Organization",
      "@id": "https://www.tiangong.earth/#organization",
      name: "TianGong Initiative",
      alternateName: "天工计划",
      url: "https://www.tiangong.earth",
      sameAs: [
        "https://github.com/tiangong-lca",
        "https://prism.tiangong.earth/",
        "https://docs.tiangong.earth/",
        "https://tidas.tiangong.earth/",
        "https://pcr.tiangong.earth/",
        "https://lcdn.tiangong.earth/",
      ],
    });
    expect(tiangongOrganizationSameAs).toHaveLength(6);
    expect(ld["@graph"][1]).toMatchObject({
      "@type": "WebSite",
      "@id": "https://www.tiangong.earth/#website",
      name: "TianGong LCA",
      alternateName: "天工 LCA",
      publisher: { "@id": "https://www.tiangong.earth/#organization" },
    });
  });

  it("keeps Atlas WebSite JSON-LD isolated without TianGong Organization or sameAs", () => {
    const ld = portalWebsiteJsonLd("atlas");
    expect(ld["@graph"]).toHaveLength(1);
    expect(ld["@graph"][0]).toEqual({
      "@type": "WebSite",
      "@id": "https://www.tiangong.earth/#website",
      name: "Atlas",
      url: "https://www.tiangong.earth",
      inLanguage: [...locales],
    });
    const serialized = JSON.stringify(ld);
    expect(serialized).not.toContain("Organization");
    expect(serialized).not.toContain("#organization");
    expect(serialized).not.toContain("sameAs");
    expect(serialized).not.toContain("publisher");
  });
});

describe("database guide JSON-LD", () => {
  beforeEach(() => {
    vi.stubEnv("SITE_URL", "https://www.tiangong.earth");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(locales)(
    "emits BreadcrumbList, WebPage, publisher, and valid Dataset mentions for TianGong in %s",
    (locale) => {
      const messages = dictionaries[locale];
      const ld = databaseGuideJsonLd({
        locale,
        title: messages.DatabaseGuide.title,
        description: messages.DatabaseGuide.description,
        homeLabel: messages.Common.home,
        exampleLabels: {
          geography: messages.DatabaseGuide.exampleGeographyLabel,
          year: messages.DatabaseGuide.exampleYearLabel,
          unit: messages.DatabaseGuide.exampleUnitLabel,
          source: messages.DatabaseGuide.exampleSourceLabel,
          access: messages.DatabaseGuide.exampleAccessLabel,
          accessValue: messages.DatabaseGuide.exampleAccessValue,
        },
        site: "tiangong",
      });

      const pageUrl = `https://www.tiangong.earth/${locale}/lca-database`;
      const homeUrl = `https://www.tiangong.earth/${locale}`;

      expect(ld["@context"]).toBe("https://schema.org");
      expect(ld["@graph"]).toHaveLength(2);

      const [breadcrumb, webpage] = ld["@graph"];
      expect(breadcrumb).toEqual({
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: messages.Common.home, item: homeUrl },
          { "@type": "ListItem", position: 2, name: messages.DatabaseGuide.title, item: pageUrl },
        ],
      });

      expect(webpage).toMatchObject({
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: messages.DatabaseGuide.title,
        description: messages.DatabaseGuide.description,
        inLanguage: locale,
        isPartOf: { "@id": "https://www.tiangong.earth/#website" },
        breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
        publisher: { "@id": "https://www.tiangong.earth/#organization" },
      });

      const mentions = webpage.mentions ?? [];
      expect(mentions).toHaveLength(tiangongRepresentativeProcessExamples.length);
      for (const [index, example] of tiangongRepresentativeProcessExamples.entries()) {
        const entry = mentions[index]!;
        expect(entry["@type"]).toBe("Dataset");
        expect(entry.name).toBe(localizedExampleField(example.title, locale));
        expect(entry.url).toBe(`https://www.tiangong.earth/${locale}/process/${example.id}`);
        expect(entry.url).not.toContain("@");
        expect(entry.identifier).toBe(`${example.id}@${example.version}`);
        expect(entry.version).toBe(example.version);
        expect(entry.isAccessibleForFree).toBe(true);
        expect("license" in entry).toBe(false);
        expect(entry.description.length).toBeGreaterThanOrEqual(50);
        expect(entry.description.length).toBeLessThanOrEqual(5000);
        expect(Array.from(entry.description).length).toBeGreaterThanOrEqual(50);
        expect(Array.from(entry.description).length).toBeLessThanOrEqual(5000);
        expect(entry.description).toContain(example.referenceYear);
        expect(entry.description).toContain(example.functionalUnit);
        expect(entry.description).toContain(localizedExampleField(example.source, locale));
        expect(entry.description).toContain(messages.DatabaseGuide.exampleAccessValue);
      }
    },
  );

  it.each(locales)(
    "emits BreadcrumbList and WebPage only without TianGong entities for Atlas in %s",
    (locale) => {
      vi.stubEnv("SITE_URL", "https://atlas.example");
      const messages = siteMessages(dictionaries[locale], locale, "atlas");
      const ld = databaseGuideJsonLd({
        locale,
        title: messages.DatabaseGuide.title,
        description: messages.DatabaseGuide.description,
        homeLabel: messages.Common.home,
        exampleLabels: {
          geography: messages.DatabaseGuide.exampleGeographyLabel,
          year: messages.DatabaseGuide.exampleYearLabel,
          unit: messages.DatabaseGuide.exampleUnitLabel,
          source: messages.DatabaseGuide.exampleSourceLabel,
          access: messages.DatabaseGuide.exampleAccessLabel,
          accessValue: messages.DatabaseGuide.exampleAccessValue,
        },
        site: "atlas",
      });

      const pageUrl = `https://atlas.example/${locale}/lca-database`;
      const [breadcrumb, webpage] = ld["@graph"];
      expect(breadcrumb["@type"]).toBe("BreadcrumbList");
      expect(webpage).toEqual({
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: messages.DatabaseGuide.title,
        description: messages.DatabaseGuide.description,
        inLanguage: locale,
        isPartOf: { "@id": "https://atlas.example/#website" },
        breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
      });
      const serialized = JSON.stringify(ld);
      expect(serialized).not.toContain("#organization");
      expect(serialized).not.toContain("publisher");
      expect(serialized).not.toContain("mentions");
      expect(serialized).not.toContain("Dataset");
      expect(serialized).not.toMatch(/tiangong|天工|prism|lcdn/iu);
    },
  );
});
