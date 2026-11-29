import type { Metadata } from "next";

import {
  localizedExampleField,
  tiangongRepresentativeProcessExamples,
} from "@/features/catalog/database-guide-examples";
import { formatGeographyCode } from "@/i18n/geography";
import { BROWSER_FALLBACK_LOCALE } from "@/i18n/preference";
import { localePath, locales, type PortalLocale } from "@/i18n/routing";
import { brandConfig } from "@/server/brand";
import type { SiteId } from "@/sites/config";

const openGraphLocales: Record<PortalLocale, string> = {
  "zh-CN": "zh_CN",
  en: "en_US",
  de: "de_DE",
  fr: "fr_FR",
};

/**
 * The origin every public URL is published from.
 *
 * A production deployment must name its public origin: a missing, blank or non-origin value fails
 * closed instead of silently publishing loopback URLs, which is how a wrong canonical or sitemap
 * would otherwise reach search engines unnoticed. An explicit loopback origin stays valid, because
 * local runs, CI fixtures and the fixture-backed E2E lane deliberately serve from their own host;
 * the returned origin never carries a path or credentials.
 */
export function publicSiteUrl(env: Record<string, string | undefined> = process.env): URL {
  const raw = env.SITE_URL?.trim();
  if (!raw) {
    if (env.NODE_ENV === "production") {
      throw new Error("SITE_URL must name the public origin in production; it is unset.");
    }
    return new URL("http://localhost:3000");
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`SITE_URL must be an absolute http(s) origin; received ${raw}`);
  }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error(`SITE_URL must be a credential-free http(s) origin; received ${raw}`);
  }
  return new URL(parsed.origin);
}

/**
 * Provider ownership verification for the canonical public origin, published only when the
 * deployment supplies the code. The token is a public value but stays in the environment, so an
 * unset value publishes no marker at all rather than a stale or placeholder one.
 */
export function siteVerificationMetadata(
  env: Record<string, string | undefined> = process.env,
): Pick<Metadata, "verification"> {
  const baidu = env.BAIDU_SITE_VERIFICATION?.trim();
  return baidu ? { verification: { other: { "baidu-site-verification": baidu } } } : {};
}

/**
 * Single source of truth for the public indexing gate, read by `src/app/robots.ts` and by every
 * page's robots directive. Page metadata is defense-in-depth beside the crawl rules, never a
 * replacement for them: while robots.txt disallows a path, a crawler does not fetch it, so a
 * `noindex` there cannot be read and its presence is not proof of removal.
 */
export function publicIndexingEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.PORTAL_PUBLIC_INDEXING === "enabled";
}

/**
 * Same-content fallback-language URL aligned with unheaded `/` negotiation (`BROWSER_FALLBACK_LOCALE`).
 * `/` responds with a request-aware 307 redirect rather than indexable content, so `x-default`
 * points directly to the matching real fallback page instead of advertising a redirect.
 */
export function defaultLanguagePath(path: string): string {
  return localePath(BROWSER_FALLBACK_LOCALE, path.replace(/^\/+/, ""));
}

type LocalizedMetadataInput = {
  locale: PortalLocale;
  path?: string;
  canonical?: string;
  alternateLocales?: readonly PortalLocale[] | null;
  xDefaultLocale?: PortalLocale;
  title: string;
  description: string;
  index?: boolean;
  follow?: boolean;
};

export function localizedMetadata({
  alternateLocales,
  canonical,
  description,
  follow = true,
  index,
  locale,
  path = "",
  title,
  xDefaultLocale,
}: LocalizedMetadataInput): Metadata {
  const normalizedPath = path.replace(/^\/+/, "");
  const effectiveAlternates = alternateLocales === undefined ? locales : alternateLocales;
  let languages: Record<string, string> | undefined;
  if (effectiveAlternates && effectiveAlternates.length > 0) {
    const resolvedXDefault =
      xDefaultLocale ??
      (effectiveAlternates.includes(BROWSER_FALLBACK_LOCALE)
        ? BROWSER_FALLBACK_LOCALE
        : effectiveAlternates[0]!);
    languages = {
      ...Object.fromEntries(
        effectiveAlternates.map((candidate) => [candidate, localePath(candidate, normalizedPath)]),
      ),
      "x-default": localePath(resolvedXDefault, normalizedPath),
    };
  }

  return {
    alternates: {
      canonical: canonical ?? localePath(locale, normalizedPath),
      ...(languages ? { languages } : {}),
    },
    description,
    openGraph: {
      siteName: brandConfig.alt[locale],
      description,
      images: [
        {
          alt: brandConfig.alt[locale],
          height: brandConfig.socialHeight,
          url: brandConfig.socialImage,
          width: brandConfig.socialWidth,
        },
      ],
      locale: openGraphLocales[locale],
      title,
      type: "website",
    },
    robots: {
      follow,
      // The global gate wins over an explicit `index: true`; a page may still opt out on its own.
      index: publicIndexingEnabled() && index !== false,
    },
    // Locale-aware pages must not inherit the root document's Chinese title template.
    title: { absolute: `${title} · ${brandConfig.alt[locale]}` },
  };
}

export function absolutePortalUrl(path: string): string {
  return new URL(path, publicSiteUrl()).toString();
}

export const tiangongOrganizationSameAs = [
  "https://github.com/tiangong-lca",
  "https://prism.tiangong.earth/",
  "https://docs.tiangong.earth/",
  "https://tidas.tiangong.earth/",
  "https://pcr.tiangong.earth/",
  "https://lcdn.tiangong.earth/",
] as const;

/** Site identity does not imply authorship, review or licensing of individual datasets. */
export function portalWebsiteJsonLd(site: SiteId = brandConfig.site) {
  const origin = publicSiteUrl().origin;
  if (site === "atlas")
    return {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebSite",
          "@id": `${origin}/#website`,
          name: "Atlas",
          url: origin,
          inLanguage: [...locales],
        },
      ],
    };
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${origin}/#organization`,
        name: "TianGong Initiative",
        alternateName: "天工计划",
        url: origin,
        sameAs: [...tiangongOrganizationSameAs],
      },
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        name: "TianGong LCA",
        alternateName: "天工 LCA",
        url: origin,
        inLanguage: [...locales],
        publisher: { "@id": `${origin}/#organization` },
      },
    ],
  };
}

export type DatabaseGuideExampleLabels = {
  geography: string;
  year: string;
  unit: string;
  source: string;
  access: string;
  accessValue: string;
};

type DatabaseGuideJsonLdInput = {
  locale: PortalLocale;
  title: string;
  description: string;
  homeLabel: string;
  exampleLabels: DatabaseGuideExampleLabels;
  site?: SiteId;
};

/**
 * Structured data for `/[locale]/lca-database`: breadcrumbs, webpage identity, and (on TianGong
 * only) references to the three visibly rendered representative public process datasets.
 */
export function databaseGuideJsonLd({
  locale,
  title,
  description,
  homeLabel,
  exampleLabels,
  site = brandConfig.site,
}: DatabaseGuideJsonLdInput) {
  const origin = publicSiteUrl().origin;
  const homeUrl = absolutePortalUrl(localePath(locale));
  const pageUrl = absolutePortalUrl(localePath(locale, "lca-database"));
  const breadcrumbId = `${pageUrl}#breadcrumb`;
  const separator = locale === "zh-CN" ? "；" : "; ";
  const colon = locale === "zh-CN" ? "：" : locale === "fr" ? " : " : ": ";

  const mentions =
    site === "atlas"
      ? undefined
      : tiangongRepresentativeProcessExamples.map((example) => {
          const name = localizedExampleField(example.title, locale);
          const geography =
            formatGeographyCode(example.geographyCode, locale) ?? example.geographyCode;
          const source = localizedExampleField(example.source, locale);
          const datasetDescription = [
            name,
            `${exampleLabels.geography}${colon}${geography}`,
            `${exampleLabels.year}${colon}${example.referenceYear}`,
            `${exampleLabels.unit}${colon}${example.functionalUnit}`,
            `${exampleLabels.source}${colon}${source}`,
            `${exampleLabels.access}${colon}${exampleLabels.accessValue}`,
          ].join(separator);

          return {
            "@type": "Dataset",
            name,
            description: datasetDescription,
            url: absolutePortalUrl(localePath(locale, `process/${example.id}`)),
            identifier: `${example.id}@${example.version}`,
            version: example.version,
            isAccessibleForFree: true,
            spatialCoverage: geography,
            temporalCoverage: example.referenceYear,
          };
        });

  const breadcrumb = {
    "@type": "BreadcrumbList" as const,
    "@id": breadcrumbId,
    itemListElement: [
      {
        "@type": "ListItem" as const,
        position: 1,
        name: homeLabel,
        item: homeUrl,
      },
      {
        "@type": "ListItem" as const,
        position: 2,
        name: title,
        item: pageUrl,
      },
    ],
  };

  const webpage = {
    "@type": "WebPage" as const,
    "@id": `${pageUrl}#webpage`,
    url: pageUrl,
    name: title,
    description,
    inLanguage: locale,
    isPartOf: { "@id": `${origin}/#website` },
    breadcrumb: { "@id": breadcrumbId },
    ...(site === "atlas"
      ? {}
      : {
          publisher: { "@id": `${origin}/#organization` },
          mentions,
        }),
  };

  return {
    "@context": "https://schema.org" as const,
    "@graph": [breadcrumb, webpage] as [typeof breadcrumb, typeof webpage],
  };
}
