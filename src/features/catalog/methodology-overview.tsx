import {
  BookOpenIcon,
  EyeIcon,
  GitCompareArrowsIcon,
  HistoryIcon,
  ScanSearchIcon,
} from "lucide-react";
import { PortalPage } from "@/components/shell/portal-page";
import type { PortalLocale } from "@/i18n/routing";
import { publicResources } from "@/lib/public-resources";
import type { SiteId } from "@/sites/config";

/** @import import { MethodologyOverview } from "@/features/catalog/methodology-overview"; */
export function MethodologyOverview({
  labels,
  locale,
  site = "tiangong",
}: {
  labels: (typeof import("@/i18n/messages/en.json"))["Methodology"];
  locale?: PortalLocale;
  site?: SiteId;
}) {
  const sections = [
    ["visibility", EyeIcon],
    ["comparability", GitCompareArrowsIcon],
    ["provenance", ScanSearchIcon],
    ["withdrawal", HistoryIcon],
    ["licensing", EyeIcon],
    ["searchHelp", ScanSearchIcon],
    ["selectionHelp", GitCompareArrowsIcon],
  ] as const;
  const resources = site === "tiangong" && locale ? publicResources(locale) : null;
  const deepDocLinks = resources
    ? ([
        ["deepDocsOverview", resources.databaseOverview],
        ["deepDocsProduction", resources.databaseProduction],
        ["deepDocsModelingRules", resources.modelingRules],
        ["deepDocsDataQuality", resources.dataQuality],
        ["deepDocsModeling", resources.databaseModeling],
        ["deepDocsSupplyMarkets", resources.supplyMarkets],
        ["deepDocsLciaMethods", resources.lciaMethods],
        ["deepDocsGeneratedData", resources.generatedData],
        ["deepDocsReadingDataset", resources.readingDataset],
        ["deepDocsVersionsCitation", resources.versionsCitation],
        ["deepDocsComparison", resources.databaseComparison],
        ["deepDocsGlossary", resources.databaseGlossary],
      ] as const)
    : null;
  return (
    <PortalPage title={labels.title} description={labels.description}>
      <div className="methodology-layout">
        <nav className="methodology-index" aria-label={labels.title}>
          {sections.map(([key], index) => (
            <a href={`#${key}`} key={key}>
              <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              {labels[key]}
            </a>
          ))}
          {resources && (
            <a href="#deep-docs">
              <span aria-hidden="true">{String(sections.length + 1).padStart(2, "0")}</span>
              {labels.deepDocs}
            </a>
          )}
        </nav>
        <div className="methodology-sections">
          {sections.map(([key, Icon]) => (
            <section id={key} key={key}>
              <div className="methodology-section-icon">
                <Icon aria-hidden="true" />
              </div>
              <div>
                <h2>{labels[key]}</h2>
                <p>{labels[`${key}Body`]}</p>
              </div>
            </section>
          ))}
          {resources && deepDocLinks && (
            <section id="deep-docs">
              <div className="methodology-section-icon">
                <BookOpenIcon aria-hidden="true" />
              </div>
              <div>
                <h2>{labels.deepDocs}</h2>
                <p>{labels.deepDocsBody}</p>
                <ul className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
                  {deepDocLinks.map(([key, href]) => (
                    <li key={key}>
                      <a
                        className="text-foreground inline-block py-1 text-[15px] underline underline-offset-4"
                        href={href}
                      >
                        {labels[key]}
                      </a>
                    </li>
                  ))}
                </ul>
                <div className="mt-4">
                  <a
                    className="text-foreground inline-block py-1 text-[15px] font-semibold underline underline-offset-4"
                    href={resources.databaseDocs}
                  >
                    {labels.deepDocsHub}
                  </a>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </PortalPage>
  );
}
