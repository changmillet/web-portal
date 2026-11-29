import type { SiteId } from "@/sites/config";
import { atlasInformation, lifeCycleInitiativeUrl } from "@/sites/atlas/information";
import { ArrowRightIcon, ExternalLinkIcon } from "lucide-react";

import { FeedbackLink as Link } from "@/components/shell/feedback-link";
import { PortalPage } from "@/components/shell/portal-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  localizedExampleField,
  tiangongRepresentativeProcessExamples,
} from "@/features/catalog/database-guide-examples";
import { formatGeographyCode } from "@/i18n/geography";
import { localePath, type PortalLocale } from "@/i18n/routing";
import { publicResources } from "@/lib/public-resources";
import type { PublicCatalogSummary } from "@/server/contracts/portal";

type Dictionary = typeof import("@/i18n/messages/en.json");

/**
 * A substantive data-selection entry point using only the public catalog's own facts.
 * @import import { DatabaseGuide } from "@/features/catalog/database-guide";
 */
export function DatabaseGuide({
  locale,
  labels,
  common,
  summary,
  site = "tiangong",
}: {
  locale: PortalLocale;
  labels: Dictionary["DatabaseGuide"];
  common: Dictionary["Common"];
  site?: SiteId;
  summary: PublicCatalogSummary | null;
}) {
  const atlas = atlasInformation[locale];
  const resources = publicResources(locale);
  const number = new Intl.NumberFormat(locale);
  const latestUpdate = summary?.latestModifiedAt
    ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(
        new Date(summary.latestModifiedAt),
      )
    : null;
  return (
    <PortalPage title={labels.title} description={labels.description}>
      <div className="flex flex-col gap-10" data-database-guide>
        <section
          className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,0.45fr)]"
          aria-labelledby="catalog-title"
        >
          <div className="flex max-w-prose flex-col gap-5">
            <h2 id="catalog-title" className="font-heading text-2xl font-semibold">
              {labels.catalogTitle}
            </h2>
            <p className="leading-7">{labels.catalogBody}</p>
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <Link href={localePath(locale, "browse/process")}>
                  {labels.processAction}
                  <ArrowRightIcon data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={localePath(locale, "browse/flow")}>{labels.flowAction}</Link>
              </Button>
            </div>
            <div className="flex flex-wrap gap-5">
              <Link
                className="text-foreground underline underline-offset-4"
                href={localePath(locale, "browse/region")}
              >
                {labels.regionAction}
              </Link>
              {site === "tiangong" && (
                <a className="text-foreground underline underline-offset-4" href="#examples-title">
                  {labels.examplesJumpAction}
                </a>
              )}
            </div>
          </div>
          <aside
            className="bg-muted flex flex-col gap-5 rounded-lg p-6"
            aria-labelledby="catalog-counts-title"
          >
            <h3 id="catalog-counts-title" className="font-heading text-lg font-semibold">
              {labels.countsTitle}
            </h3>
            {summary ? (
              <>
                <dl className="flex flex-col gap-5">
                  {(["process", "flow"] as const).map((kind) => (
                    <div key={kind}>
                      <dt className="text-muted-foreground">{labels[`${kind}Count`]}</dt>
                      <dd className="font-heading text-3xl font-semibold tabular-nums">
                        {number.format(summary.counts[kind])}
                      </dd>
                    </div>
                  ))}
                </dl>
                {latestUpdate && (
                  <p className="text-muted-foreground text-sm leading-6">
                    {labels.countsUpdated.replace("{date}", latestUpdate)}
                  </p>
                )}
                <p className="text-muted-foreground text-sm leading-6">{labels.countsNote}</p>
              </>
            ) : (
              <p className="leading-7">{labels.countsUnavailable}</p>
            )}
          </aside>
        </section>
        {site === "tiangong" && (
          <>
            <Separator />
            <section className="flex flex-col gap-6" aria-labelledby="examples-title">
              <div className="flex max-w-prose flex-col gap-3">
                <h2 id="examples-title" className="font-heading text-2xl font-semibold">
                  {labels.examplesTitle}
                </h2>
                <p className="text-muted-foreground leading-7">{labels.examplesIntro}</p>
              </div>
              <div className="grid gap-6 lg:grid-cols-3">
                {tiangongRepresentativeProcessExamples.map((example) => {
                  const title = localizedExampleField(example.title, locale);
                  const source = localizedExampleField(example.source, locale);
                  const geography =
                    formatGeographyCode(example.geographyCode, locale) ?? example.geographyCode;
                  const href = localePath(locale, `process/${example.id}@${example.version}`);
                  return (
                    <article key={`${example.id}@${example.version}`} className="min-w-0">
                      <Card className="flex h-full min-w-0 flex-col">
                        <CardHeader className="gap-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="secondary">{labels[example.sectorKey]}</Badge>
                            <Badge variant="outline" className="font-mono tabular-nums">
                              <span className="sr-only">{common.exactVersion}: </span>v
                              {example.version}
                            </Badge>
                          </div>
                          <CardTitle className="min-w-0 text-base leading-snug font-semibold break-words">
                            <h3 className="font-heading text-base leading-snug font-semibold">
                              <Link
                                className="text-foreground underline-offset-4 hover:underline"
                                href={href}
                              >
                                {title}
                              </Link>
                            </h3>
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="flex flex-1 flex-col gap-3">
                          <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-sm">
                            <div className="col-span-2 flex flex-col gap-0.5">
                              <dt className="text-muted-foreground text-xs font-medium">
                                {labels.exampleGeographyLabel}
                              </dt>
                              <dd className="leading-6 break-words">{geography}</dd>
                            </div>
                            <div className="flex flex-col gap-0.5">
                              <dt className="text-muted-foreground text-xs font-medium">
                                {labels.exampleYearLabel}
                              </dt>
                              <dd className="font-mono leading-6 tabular-nums">
                                {example.referenceYear}
                              </dd>
                            </div>
                            <div className="flex flex-col gap-0.5">
                              <dt className="text-muted-foreground text-xs font-medium">
                                {labels.exampleUnitLabel}
                              </dt>
                              <dd className="font-mono leading-6 tabular-nums">
                                {example.functionalUnit}
                              </dd>
                            </div>
                            <div className="col-span-2 flex flex-col gap-0.5">
                              <dt className="text-muted-foreground text-xs font-medium">
                                {labels.exampleSourceLabel}
                              </dt>
                              <dd className="leading-6 break-words">{source}</dd>
                            </div>
                            <div className="col-span-2 flex flex-col gap-0.5">
                              <dt className="text-muted-foreground text-xs font-medium">
                                {labels.exampleAccessLabel}
                              </dt>
                              <dd className="text-muted-foreground leading-6 break-words">
                                {labels.exampleAccessValue}
                              </dd>
                            </div>
                          </dl>
                        </CardContent>
                        <CardFooter className="mt-auto justify-between gap-2 text-sm">
                          <Link
                            aria-label={`${labels.exampleViewAction}: ${title}`}
                            className="text-foreground inline-flex items-center gap-1.5 font-medium underline underline-offset-4"
                            href={href}
                          >
                            {labels.exampleViewAction}
                            <ArrowRightIcon aria-hidden="true" className="size-4 shrink-0" />
                          </Link>
                        </CardFooter>
                      </Card>
                    </article>
                  );
                })}
              </div>
              <p className="text-muted-foreground max-w-prose text-sm leading-6">
                {labels.examplesFootnote}
              </p>
            </section>
          </>
        )}
        <Separator />
        <section className="flex max-w-prose flex-col gap-3" aria-labelledby="definition-title">
          <h2 id="definition-title" className="font-heading text-2xl font-semibold">
            {labels.definitionTitle}
          </h2>
          <p className="leading-7">{labels.definitionBody}</p>
        </section>
        <section className="flex flex-col gap-6" aria-labelledby="records-title">
          <h2 id="records-title" className="font-heading text-2xl font-semibold">
            {labels.recordsTitle}
          </h2>
          <div className="grid gap-8 md:grid-cols-2">
            {(["process", "flow"] as const).map((kind) => (
              <div key={kind} className="flex max-w-prose flex-col gap-3">
                <h3 className="font-heading text-lg font-semibold">{labels[`${kind}Title`]}</h3>
                <p className="leading-7">{labels[`${kind}Body`]}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="flex flex-col gap-6" aria-labelledby="results-title">
          <h2 id="results-title" className="font-heading text-2xl font-semibold">
            {labels.resultsTitle}
          </h2>
          <dl className="grid gap-8 md:grid-cols-3">
            {(["inventory", "impact", "factor"] as const).map((key) => (
              <div key={key} className="flex max-w-prose flex-col gap-3">
                <dt className="font-heading text-lg font-semibold">{labels[`${key}Title`]}</dt>
                <dd className="leading-7">{labels[`${key}Body`]}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="flex flex-col gap-6" aria-labelledby="selection-title">
          <h2 id="selection-title" className="font-heading text-2xl font-semibold">
            {labels.selectionTitle}
          </h2>
          <dl className="grid gap-x-10 gap-y-6 md:grid-cols-2">
            {(["scope", "coverage", "evidence", "version"] as const).map((key) => (
              <div key={key} className="flex max-w-prose flex-col gap-2">
                <dt className="font-heading text-lg font-semibold">{labels[`${key}Title`]}</dt>
                <dd className="leading-7">{labels[`${key}Body`]}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-5">
            <a
              className="text-foreground underline underline-offset-4"
              href={site === "atlas" ? lifeCycleInitiativeUrl : resources.dataGuide}
            >
              {site === "atlas" ? atlas.officialAction : labels.guideAction}
            </a>
            {site === "tiangong" && (
              <>
                <a
                  className="text-foreground underline underline-offset-4"
                  href={resources.databaseDocs}
                >
                  {labels.databaseDocsAction}
                </a>
                <a
                  className="text-foreground underline underline-offset-4"
                  href={resources.prismDatabaseComparison}
                >
                  {labels.prismComparisonAction}
                </a>
              </>
            )}
            <Link
              className="text-foreground underline underline-offset-4"
              href={localePath(locale, "methodology")}
            >
              {labels.methodologyAction}
            </Link>
          </div>
        </section>
        <section className="flex flex-col gap-6" aria-labelledby="workflow-title">
          <h2 id="workflow-title" className="font-heading text-2xl font-semibold">
            {labels.workflowTitle}
          </h2>
          <ol className="grid list-decimal gap-8 pl-5 md:grid-cols-3 md:gap-10">
            {(
              [
                ["find", "browse/process"],
                ["check", "methodology"],
                ["cite", "collections"],
              ] as const
            ).map(([key, path]) => (
              <li key={key} className="max-w-prose pl-1">
                <div className="flex flex-col items-start gap-3">
                  <h3 className="font-heading text-lg font-semibold">{labels[`${key}Title`]}</h3>
                  <p className="leading-7">{labels[`${key}Body`]}</p>
                  <Link
                    className="text-foreground underline underline-offset-4"
                    href={localePath(locale, path)}
                  >
                    {labels[`${key}Action`]}
                  </Link>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <Separator />
        <section className="grid gap-8 md:grid-cols-2" aria-labelledby="access-title">
          <div className="flex max-w-prose flex-col gap-3">
            <h2 id="access-title" className="font-heading text-2xl font-semibold">
              {labels.accessTitle}
            </h2>
            <p className="leading-7">{labels.accessBody}</p>
          </div>
          <div className="flex max-w-prose flex-col items-start gap-3">
            <h2 className="font-heading text-2xl font-semibold">
              {site === "atlas" ? atlas.team.title : labels.distributionTitle}
            </h2>
            <p className="leading-7">
              {site === "atlas" ? atlas.team.description : labels.distributionBody}
            </p>
            <Button asChild variant="outline">
              <a href={site === "atlas" ? lifeCycleInitiativeUrl : resources.lcdn}>
                {site === "atlas" ? atlas.officialAction : labels.distributionAction}
                <ExternalLinkIcon data-icon="inline-end" />
              </a>
            </Button>
          </div>
        </section>
        {site === "tiangong" && (
          <nav className="flex flex-col gap-5" aria-labelledby="resources-title">
            <h2 id="resources-title" className="font-heading text-2xl font-semibold">
              {labels.resourcesTitle}
            </h2>
            <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  ["docs", resources.docs],
                  ["tidas", resources.tidas],
                  ["pcr", resources.pcr],
                  ["prism", resources.prismHome],
                ] as const
              ).map(([key, href]) => (
                <div key={key} className="flex flex-col gap-2">
                  <a
                    className="text-foreground font-semibold underline underline-offset-4"
                    href={href}
                  >
                    {common[`${key}Resource`]}
                  </a>
                  <p className="text-muted-foreground leading-7">{labels[`${key}Body`]}</p>
                </div>
              ))}
            </div>
          </nav>
        )}
      </div>
    </PortalPage>
  );
}
