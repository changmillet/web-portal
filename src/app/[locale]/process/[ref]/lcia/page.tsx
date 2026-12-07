import type { Metadata } from "next";
import { FeedbackLink as Link } from "@/components/shell/feedback-link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { safePublicCursor } from "@/features/catalog/cursor";
import { normalizedDatasetRouteRef } from "@/features/catalog/exact-ref";
import { LciaPanel } from "@/features/catalog/lcia-panel";
import { mapDataset, mapLciaPage } from "@/features/catalog/map-public-data";
import { detailSubpageDescription } from "@/features/catalog/detail-metadata";
import { resolvePublicDataset } from "@/features/catalog/resolve-public-dataset";
import type { LciaViewModel } from "@/features/catalog/view-model";
import { isPortalLocale, localePath } from "@/i18n/routing";
import { absolutePortalUrl, localizedMetadata } from "@/lib/seo";
import { PortalLciaInputError, queryPublishedLcia } from "@/server/lcia/client";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/process/[ref]/lcia">): Promise<Metadata> {
  const { locale, ref } = await params;
  if (!isPortalLocale(locale)) return {};
  const dataset = await resolvePublicDataset("process", locale, ref);
  const routeRef = normalizedDatasetRouteRef(dataset.key, ref);
  const record = mapDataset(
    dataset,
    locale,
    absolutePortalUrl(`/${locale}/process/${dataset.key.id}@${dataset.key.version}/lcia`),
  );
  const t = await getTranslations({ locale, namespace: "Detail" });
  return localizedMetadata({
    description: detailSubpageDescription({
      dataset,
      description: dataset.capabilities.lciaVisible ? t("lciaDescription") : t("lciaUnavailable"),
      locale,
      title: t("lciaTitle"),
      versionLabel: t("currentVersion"),
    }),
    follow: true,
    index: false,
    locale,
    path: `process/${routeRef}/lcia`,
    title: `${t("lciaTitle")} · ${record.name}`,
  });
}

export default async function ProcessLciaPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ref: string }>;
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  const { locale, ref } = await params;
  if (!isPortalLocale(locale)) return null;
  const cursor = safePublicCursor((await searchParams).cursor);
  const dataset = await resolvePublicDataset("process", locale, ref);
  const routeRef = normalizedDatasetRouteRef(dataset.key, ref);
  const processRef = `${dataset.key.id}@${dataset.key.version}`;
  let result: LciaViewModel = { status: "unavailable" };
  let nextCursor: string | null = null;

  if (dataset.capabilities.lciaVisible) {
    try {
      const response = await queryPublishedLcia({
        cursor,
        impactCategoryId: null,
        limit: 50,
        mode: "process_all_impacts",
        processRefs: [{ id: dataset.key.id, version: dataset.key.version }],
      });
      result =
        response.status === "available"
          ? mapLciaPage(response.data, locale, processRef)
          : { status: response.status };
      nextCursor = response.status === "available" ? response.data.nextCursor : null;
    } catch (error) {
      if (!(error instanceof PortalLciaInputError)) throw error;
      result = { status: "temporarily_unavailable" };
    }
  }

  const [t, common] = await Promise.all([
    getTranslations({ locale, namespace: "Detail" }),
    getTranslations({ locale, namespace: "Common" }),
  ]);
  return (
    <section aria-labelledby="lcia-title" className="flex flex-col gap-4">
      <header>
        <h2 className="font-heading text-2xl font-semibold" id="lcia-title">
          {t("lciaTitle")}
        </h2>
        <p className="text-muted-foreground">{t("lciaDescription")}</p>
      </header>
      <LciaPanel
        labels={{
          unavailableTitle: t("lciaEmptyTitle"),
          failureTitle: t("lciaFailureTitle"),
          functionalUnit: t("functionalUnit"),
          geography: t("geography"),
          guardUnavailable: t("lciaGuardUnavailable"),
          impact: t("impact"),
          method: t("methodVersion"),
          package: t("package"),
          process: common("process"),
          publication: t("publication"),
          published: t("published"),
          referenceYear: t("referenceYear"),
          releaseDetails: t("releaseDetails"),
          context: t("lciaContext"),
          unavailable: t("lciaUnavailable"),
          unit: t("unit"),
          value: t("value"),
          verificationCode: t("verificationCode"),
        }}
        locale={locale}
        result={result}
      />
      {nextCursor ? (
        <nav aria-label={common("next")} className="flex justify-end">
          <Button asChild variant="outline">
            <Link
              href={`${localePath(locale, `process/${routeRef}/lcia`)}?cursor=${encodeURIComponent(nextCursor)}`}
            >
              {common("next")}
            </Link>
          </Button>
        </nav>
      ) : null}
    </section>
  );
}
