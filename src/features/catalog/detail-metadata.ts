import type { Metadata } from "next";

import { localizeFlowType } from "@/i18n/domain-vocabulary";
import { formatGeographyCode, geographyName } from "@/i18n/geography";
import { BROWSER_FALLBACK_LOCALE } from "@/i18n/preference";
import { localePath, type PortalLocale } from "@/i18n/routing";
import { localizedMetadata } from "@/lib/seo";
import type { LocalizedText, PublicDatasetEnvelope } from "@/server/contracts/portal";

import { availableDatasetLocales, localizedText } from "./map-public-data";

const maximumOverviewTitleNameLength = 60;
const maximumOverviewLeadNameLength = 70;
const maximumOverviewFactLength = 32;
export const maximumMetaDescriptionLength = 160;

type OverviewCopy = {
  processKind: string;
  flowKind: string;
  processLead: string;
  flowLead: string;
  referenceFlowProperty: string;
  version: string;
  separator: string;
  colon: string;
  openParen: string;
  closeParen: string;
  listSeparator: string;
  dash: string;
  sentenceEnd: string;
};

const overviewCopy: Record<PortalLocale, OverviewCopy> = {
  "zh-CN": {
    processKind: "LCA 过程数据集",
    flowKind: "LCA 流数据集",
    processLead: "LCA 过程数据集",
    flowLead: "LCA 流数据集",
    referenceFlowProperty: "参考流属性",
    version: "版本",
    separator: " · ",
    colon: "：",
    openParen: "（",
    closeParen: "）",
    listSeparator: "，",
    dash: " — ",
    sentenceEnd: "。",
  },
  en: {
    processKind: "LCA Process Dataset",
    flowKind: "LCA Flow Dataset",
    processLead: "LCA process dataset",
    flowLead: "LCA flow dataset",
    referenceFlowProperty: "Reference flow property",
    version: "Version",
    separator: " · ",
    colon: ": ",
    openParen: " (",
    closeParen: ")",
    listSeparator: ", ",
    dash: " — ",
    sentenceEnd: ". ",
  },
  de: {
    processKind: "Ökobilanz-Prozessdatensatz",
    flowKind: "Ökobilanz-Flussdatensatz",
    processLead: "Ökobilanz-Prozessdatensatz",
    flowLead: "Ökobilanz-Flussdatensatz",
    referenceFlowProperty: "Referenzflusseigenschaft",
    version: "Version",
    separator: " · ",
    colon: ": ",
    openParen: " (",
    closeParen: ")",
    listSeparator: ", ",
    dash: " – ",
    sentenceEnd: ". ",
  },
  fr: {
    processKind: "Jeu de données de processus ACV",
    flowKind: "Jeu de données de flux ACV",
    processLead: "Jeu de données de processus ACV",
    flowLead: "Jeu de données de flux ACV",
    referenceFlowProperty: "Propriété de référence du flux",
    version: "Version",
    separator: " · ",
    colon: " : ",
    openParen: " (",
    closeParen: ")",
    listSeparator: ", ",
    dash: " — ",
    sentenceEnd: ". ",
  },
};

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/gu, " ").trim();
}

/**
 * Clamp metadata text by Unicode code points without splitting surrogate pairs or breaking
 * Latin/numeric words in the middle when a word boundary is available.
 */
export function clampMetadataText(value: string, maxChars: number): string {
  const normalized = collapseWhitespace(value);
  const chars = Array.from(normalized);
  if (chars.length <= maxChars) return normalized;
  const clipped = chars.slice(0, maxChars).join("");
  const lastSpace = clipped.lastIndexOf(" ");
  const hasWordTail = /[A-Za-z0-9\u00C0-\u024F]$/u.test(clipped);
  const nextChar = chars[maxChars] ?? "";
  const splitsWord = hasWordTail && /[A-Za-z0-9\u00C0-\u024F]/u.test(nextChar);
  const cut =
    splitsWord && lastSpace >= Math.floor(maxChars * 0.4) ? clipped.slice(0, lastSpace) : clipped;
  const trimmed = cut.replace(/[\s,;:.·—–\-/([{（，；：、]+$/u, "").trim();
  return trimmed.length > 0 ? trimmed : clipped.trim();
}

function validGeoCode(code: string | null): string | undefined {
  const trimmed = code?.trim();
  if (!trimmed || trimmed.toUpperCase() === "NULL") return undefined;
  return trimmed.toUpperCase();
}

function conciseGeography(
  code: string | null,
  label: LocalizedText,
  locale: PortalLocale,
): string | undefined {
  return geographyName(code, locale) ?? localizedText(label, locale) ?? validGeoCode(code);
}

function descriptionGeography(
  code: string | null,
  label: LocalizedText,
  locale: PortalLocale,
): string | undefined {
  return formatGeographyCode(code, locale) ?? localizedText(label, locale);
}

export type DatasetOverviewLocaleSeo = {
  availableLocales: PortalLocale[];
  hasNativeText: boolean;
  canonicalPath: string;
  canonicalLocale: PortalLocale;
  alternateLocales: PortalLocale[] | null;
  xDefaultLocale: PortalLocale | undefined;
  index: boolean;
  follow: true;
  emitJsonLd: boolean;
};

export type DatasetOverviewLocaleSeoOptions = {
  isVersionedRoute?: boolean;
};

/**
 * Canonical consolidation (D1) and language truthfulness policy (D2 + C1) for Process and Flow
 * overview detail pages:
 * - Both unversioned (`/{locale}/{kind}/{uuid}`) and exact-version (`/{locale}/{kind}/{uuid}@{version}`)
 *   routes return HTTP 200 directly for human visitors and reproducible citations.
 * - Canonical always resolves to the stable unversioned path (`{kind}/{uuid}`), never a versioned URL.
 * - Translated locales (native text in names or generalComment) are indexable and may emit JSON-LD.
 *   On unversioned canonical pages they are self-canonical and emit reciprocal hreflang strictly for
 *   `availableDatasetLocales(dataset)`; on versioned pages they consolidate canonical to the unversioned
 *   URL (without noindex) and omit hreflang so non-canonical URLs do not emit non-reciprocal clusters.
 * - Untranslated locales when native English exists (D2) stay indexable (avoiding a noindex vs.
 *   cross-locale canonical conflict), canonicalize directly to unversioned `/en/{kind}/{uuid}`,
 *   omit hreflang, and withhold JSON-LD.
 * - Untranslated locales when native English is absent (C1 interim) never canonicalize to `zh-CN`:
 *   they emit `noindex, follow`, canonicalize to unversioned `/{locale}/{kind}/{uuid}`, omit
 *   hreflang, and withhold JSON-LD.
 */
export function datasetOverviewLocaleSeo(
  dataset: PublicDatasetEnvelope,
  locale: PortalLocale,
  options: DatasetOverviewLocaleSeoOptions = {},
): DatasetOverviewLocaleSeo {
  const unversionedPath = `${dataset.key.kind}/${dataset.key.id}`;
  const isVersionedRoute = options.isVersionedRoute === true;
  const available = availableDatasetLocales(dataset);
  const hasNativeText = available.includes(locale);
  const hasEnglish = available.includes("en");

  if (hasNativeText) {
    const xDefaultLocale = isVersionedRoute
      ? undefined
      : available.includes(BROWSER_FALLBACK_LOCALE)
        ? BROWSER_FALLBACK_LOCALE
        : available[0]!;
    return {
      availableLocales: available,
      hasNativeText: true,
      canonicalPath: localePath(locale, unversionedPath),
      canonicalLocale: locale,
      alternateLocales: isVersionedRoute ? null : available,
      xDefaultLocale,
      index: true,
      follow: true,
      emitJsonLd: true,
    };
  }

  if (hasEnglish) {
    return {
      availableLocales: available,
      hasNativeText: false,
      canonicalPath: localePath("en", unversionedPath),
      canonicalLocale: "en",
      alternateLocales: null,
      xDefaultLocale: undefined,
      index: true,
      follow: true,
      emitJsonLd: false,
    };
  }

  return {
    availableLocales: available,
    hasNativeText: false,
    canonicalPath: localePath(locale, unversionedPath),
    canonicalLocale: locale,
    alternateLocales: null,
    xDefaultLocale: undefined,
    index: false,
    follow: true,
    emitJsonLd: false,
  };
}

/**
 * Build an intent-bearing, factual `<title>` fragment (before brand suffix) for Process and Flow
 * overview pages using only real structured fields present on the record.
 */
export function datasetOverviewTitle(dataset: PublicDatasetEnvelope, locale: PortalLocale): string {
  const copy = overviewCopy[locale];
  const metadata = dataset.metadata;
  const name = localizedText(metadata.names, locale);

  if (metadata.kind === "process") {
    const geo = conciseGeography(metadata.geography.code, metadata.geography.label, locale);
    const year = metadata.referenceYear !== null ? String(metadata.referenceYear) : undefined;
    const qualifiers = [
      geo ? clampMetadataText(geo, maximumOverviewFactLength) : undefined,
      year,
    ].filter((value): value is string => Boolean(value));

    if (name) {
      const clampedName = clampMetadataText(name, maximumOverviewTitleNameLength);
      const context =
        qualifiers.length > 0
          ? `${copy.openParen}${qualifiers.join(copy.listSeparator)}${copy.closeParen}`
          : "";
      return `${clampedName}${context}${copy.dash}${copy.processKind}`;
    }

    const fallbackQualifiers = [...qualifiers, `v${dataset.key.version}`];
    return `${copy.processKind}${copy.openParen}${fallbackQualifiers.join(copy.listSeparator)}${copy.closeParen}`;
  }

  const cas = metadata.casNumber ? `CAS ${metadata.casNumber}` : undefined;
  const flowType =
    metadata.flowType !== "unknown" ? localizeFlowType(metadata.flowType, locale) : undefined;
  const supplyGeo = conciseGeography(
    metadata.locationOfSupply.code,
    metadata.locationOfSupply.label,
    locale,
  );
  const qualifiers = [
    cas,
    flowType,
    !cas && supplyGeo ? clampMetadataText(supplyGeo, maximumOverviewFactLength) : undefined,
  ].filter((value): value is string => Boolean(value));

  if (name) {
    const clampedName = clampMetadataText(name, maximumOverviewTitleNameLength);
    const context =
      qualifiers.length > 0
        ? `${copy.openParen}${qualifiers.join(copy.listSeparator)}${copy.closeParen}`
        : "";
    return `${clampedName}${context}${copy.dash}${copy.flowKind}`;
  }

  const fallbackQualifiers = [...qualifiers, `v${dataset.key.version}`];
  return `${copy.flowKind}${copy.openParen}${fallbackQualifiers.join(copy.listSeparator)}${copy.closeParen}`;
}

/**
 * Build a factual `<meta name="description">` for Process and Flow overview pages using only real
 * structured attributes and public `generalComment` present on the record, never fabricating text
 * or falling back to a bare UUID.
 */
export function datasetOverviewDescription(
  dataset: PublicDatasetEnvelope,
  locale: PortalLocale,
): string {
  const copy = overviewCopy[locale];
  const metadata = dataset.metadata;
  const name = localizedText(metadata.names, locale);
  const commentRaw = localizedText(metadata.generalComment, locale);
  const comment = commentRaw ? collapseWhitespace(commentRaw) : undefined;

  if (metadata.kind === "process") {
    const geo = descriptionGeography(metadata.geography.code, metadata.geography.label, locale);
    const year = metadata.referenceYear !== null ? String(metadata.referenceYear) : undefined;
    const functionalUnit =
      metadata.functionalUnit.amount && metadata.functionalUnit.unit
        ? `${metadata.functionalUnit.amount} ${metadata.functionalUnit.unit}`
        : localizedText(metadata.functionalUnit.description, locale);
    const safeGeo = geo ? clampMetadataText(geo, maximumOverviewFactLength) : undefined;
    const safeUnit = functionalUnit
      ? clampMetadataText(functionalUnit, maximumOverviewFactLength)
      : undefined;

    if (comment) {
      const leadName = name
        ? clampMetadataText(name, maximumOverviewLeadNameLength)
        : copy.processLead;
      const facts = [safeGeo, year, safeUnit, `v${dataset.key.version}`].filter(
        (value): value is string => Boolean(value),
      );
      const prefix = `${leadName}${copy.openParen}${facts.join(copy.listSeparator)}${copy.closeParen}${copy.sentenceEnd}`;
      return clampMetadataText(`${prefix}${comment}`, maximumMetaDescriptionLength);
    }

    const lead = name
      ? `${copy.processLead}${copy.colon}${clampMetadataText(name, maximumOverviewLeadNameLength)}`
      : copy.processLead;
    const parts = [
      lead,
      safeGeo,
      year,
      safeUnit,
      `${copy.version}${copy.colon}${dataset.key.version}`,
    ].filter((value): value is string => Boolean(value));
    return clampMetadataText(parts.join(copy.separator), maximumMetaDescriptionLength);
  }

  const flowType =
    metadata.flowType !== "unknown" ? localizeFlowType(metadata.flowType, locale) : undefined;
  const cas = metadata.casNumber ? `CAS ${metadata.casNumber}` : undefined;
  const flowProp = metadata.referenceFlowProperty
    ? localizedText(metadata.referenceFlowProperty.name, locale)
    : undefined;
  const supplyGeo = descriptionGeography(
    metadata.locationOfSupply.code,
    metadata.locationOfSupply.label,
    locale,
  );
  const safeGeo = supplyGeo ? clampMetadataText(supplyGeo, maximumOverviewFactLength) : undefined;
  const safeProp = flowProp ? clampMetadataText(flowProp, maximumOverviewFactLength) : undefined;

  if (comment) {
    const leadName = name ? clampMetadataText(name, maximumOverviewLeadNameLength) : copy.flowLead;
    const facts = [flowType, cas, safeGeo, `v${dataset.key.version}`].filter(
      (value): value is string => Boolean(value),
    );
    const prefix = `${leadName}${copy.openParen}${facts.join(copy.listSeparator)}${copy.closeParen}${copy.sentenceEnd}`;
    return clampMetadataText(`${prefix}${comment}`, maximumMetaDescriptionLength);
  }

  const lead = name
    ? `${copy.flowLead}${copy.colon}${clampMetadataText(name, maximumOverviewLeadNameLength)}`
    : copy.flowLead;
  const flowPropPart = safeProp
    ? `${copy.referenceFlowProperty}${copy.colon}${safeProp}`
    : undefined;
  const parts = [
    lead,
    flowType,
    cas,
    flowPropPart,
    safeGeo,
    `${copy.version}${copy.colon}${dataset.key.version}`,
  ].filter((value): value is string => Boolean(value));
  return clampMetadataText(parts.join(copy.separator), maximumMetaDescriptionLength);
}

export function datasetOverviewMetadata(
  dataset: PublicDatasetEnvelope,
  locale: PortalLocale,
  options: DatasetOverviewLocaleSeoOptions = {},
): Metadata {
  const unversionedPath = `${dataset.key.kind}/${dataset.key.id}`;
  const seo = datasetOverviewLocaleSeo(dataset, locale, options);

  return localizedMetadata({
    alternateLocales: seo.alternateLocales,
    canonical: seo.canonicalPath,
    description: datasetOverviewDescription(dataset, locale),
    follow: seo.follow,
    index: seo.index,
    locale,
    path: unversionedPath,
    title: datasetOverviewTitle(dataset, locale),
    xDefaultLocale: seo.xDefaultLocale,
  });
}

/**
 * Describe a detail subpage using its public identity and purpose. Use the authored name's
 * existing language fallback, not mapDataset's identifier fallback; missing names stay omitted.
 * A version distinguishes same-named records without padding the description with a UUID.
 * The caller supplies purpose or known-unavailable text, never inferred amounts or results.
 */
export function detailSubpageDescription({
  dataset,
  description,
  locale,
  title,
  versionLabel,
}: {
  dataset: PublicDatasetEnvelope;
  description: string;
  locale: PortalLocale;
  title: string;
  versionLabel: string;
}): string {
  const name = localizedText(dataset.metadata.names, locale);
  const identity = [title, name, `${versionLabel}: ${dataset.key.version}`]
    .filter(Boolean)
    .join(" · ");
  return `${identity}. ${description}`;
}
