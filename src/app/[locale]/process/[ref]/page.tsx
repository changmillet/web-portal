import type { Metadata } from "next";

import { DatasetJsonLd } from "@/features/catalog/dataset-json-ld";
import {
  datasetOverviewLocaleSeo,
  datasetOverviewMetadata,
} from "@/features/catalog/detail-metadata";
import { isUnversionedDatasetRouteRef } from "@/features/catalog/exact-ref";
import { mapDataset } from "@/features/catalog/map-public-data";
import { OverviewPanel } from "@/features/catalog/overview-panel";
import { resolvePublicDataset } from "@/features/catalog/resolve-public-dataset";
import { isPortalLocale } from "@/i18n/routing";
import { absolutePortalUrl } from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/process/[ref]">): Promise<Metadata> {
  const { locale, ref } = await params;
  if (!isPortalLocale(locale)) return {};
  const dataset = await resolvePublicDataset("process", locale, ref);
  return datasetOverviewMetadata(dataset, locale, {
    isVersionedRoute: !isUnversionedDatasetRouteRef(ref),
  });
}

export default async function ProcessOverviewPage({
  params,
}: PageProps<"/[locale]/process/[ref]">) {
  const { locale, ref } = await params;
  if (!isPortalLocale(locale)) return null;
  const dataset = await resolvePublicDataset("process", locale, ref);
  const seo = datasetOverviewLocaleSeo(dataset, locale, {
    isVersionedRoute: !isUnversionedDatasetRouteRef(ref),
  });
  const citationUrl = absolutePortalUrl(
    `/${locale}/process/${dataset.key.id}@${dataset.key.version}`,
  );
  const record = mapDataset(dataset, locale, citationUrl);

  return (
    <>
      {seo.emitJsonLd ? (
        <DatasetJsonLd
          canonicalUrl={absolutePortalUrl(seo.canonicalPath)}
          dataset={dataset}
          locale={locale}
        />
      ) : null}
      <OverviewPanel locale={locale} record={record} />
    </>
  );
}
