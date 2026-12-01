import type { PortalLocale } from "@/i18n/routing";

/** Public destinations retain each site's own language and publication boundaries. */
export function publicResources(locale: PortalLocale) {
  const docsLocale = locale === "zh-CN" ? "zh" : locale;
  const docsHome = locale === "zh-CN" ? "/" : `/${locale}/`;
  const databaseDocsBase = `https://docs.tiangong.earth/${docsLocale}/docs/database`;
  const prismLocale = locale === "zh-CN" ? "zh" : "en";
  return {
    docs: `https://docs.tiangong.earth${docsHome}`,
    dataGuide: `https://docs.tiangong.earth/${docsLocale}/docs/user-guide/data-use/`,
    databaseDocs: `${databaseDocsBase}/`,
    databaseOverview: `${databaseDocsBase}/overview/`,
    databaseProduction: `${databaseDocsBase}/production/`,
    modelingRules: `${databaseDocsBase}/modeling-rules/`,
    dataQuality: `${databaseDocsBase}/data-quality/`,
    databaseModeling: `${databaseDocsBase}/modeling/`,
    supplyMarkets: `${databaseDocsBase}/supply-markets/`,
    lciaMethods: `${databaseDocsBase}/lcia-methods/`,
    generatedData: `${databaseDocsBase}/generated-data/`,
    readingDataset: `${databaseDocsBase}/reading-a-dataset/`,
    versionsCitation: `${databaseDocsBase}/versions-citation/`,
    databaseComparison: `${databaseDocsBase}/comparison/`,
    databaseGlossary: `${databaseDocsBase}/glossary/`,
    tidas: `https://tidas.tiangong.earth${docsHome}`,
    pcr: `https://pcr.tiangong.earth${locale === "zh-CN" ? "/" : "/en/"}`,
    prismHome: `https://prism.tiangong.earth${locale === "zh-CN" ? "/" : "/en/"}`,
    prismDatabaseComparison: `https://prism.tiangong.earth/${prismLocale}/docs/book/lca-database-landscape-and-history/`,
    lcdn: "https://lcdn.tiangong.earth/",
  } as const;
}
