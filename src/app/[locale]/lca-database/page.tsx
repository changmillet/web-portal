import { brandConfig } from "@/server/brand";
import type { Metadata } from "next";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { DatabaseGuide } from "@/features/catalog/database-guide";
import { isPortalLocale } from "@/i18n/routing";
import { databaseGuideJsonLd, localizedMetadata } from "@/lib/seo";
import type { PublicCatalogSummary } from "@/server/contracts/portal";
import { getPublicCatalogSummary } from "@/server/data/catalog";
import { PortalDataError } from "@/server/data/supabase-rpc";

export const revalidate = 300;

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/lca-database">): Promise<Metadata> {
  const { locale } = await params;
  if (!isPortalLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "DatabaseGuide" });
  return localizedMetadata({
    locale,
    path: "lca-database",
    title: t("title"),
    description: t("description"),
  });
}

export default async function DatabasePage({ params }: PageProps<"/[locale]/lca-database">) {
  const { locale } = await params;
  if (!isPortalLocale(locale)) notFound();
  setRequestLocale(locale);
  const messages = await getMessages({ locale });
  let summary: PublicCatalogSummary | null = null;
  try {
    // Client configuration can fail before a Promise exists; unavailable counts must not
    // prevent the public guidance from rendering in either that case or an upstream outage.
    summary = await getPublicCatalogSummary();
  } catch (error) {
    if (!(error instanceof PortalDataError)) throw error;
  }
  const jsonLd = databaseGuideJsonLd({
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
    site: brandConfig.site,
  });
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replaceAll("<", "\\u003c"),
        }}
      />
      <DatabaseGuide
        site={brandConfig.site}
        locale={locale}
        labels={messages.DatabaseGuide}
        common={messages.Common}
        summary={summary}
      />
    </>
  );
}
