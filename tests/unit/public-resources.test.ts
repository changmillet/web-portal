import { describe, expect, it } from "vitest";
import { locales } from "@/i18n/routing";
import { publicResources } from "@/lib/public-resources";

describe("public resource language boundaries", () => {
  it("uses the default Chinese homes but the real zh document routes", () => {
    expect(publicResources("zh-CN")).toMatchObject({
      docs: "https://docs.tiangong.earth/",
      tidas: "https://tidas.tiangong.earth/",
      pcr: "https://pcr.tiangong.earth/",
      prismHome: "https://prism.tiangong.earth/",
      prismDatabaseComparison:
        "https://prism.tiangong.earth/zh/docs/book/lca-database-landscape-and-history/",
      dataGuide: "https://docs.tiangong.earth/zh/docs/user-guide/data-use/",
      databaseDocs: "https://docs.tiangong.earth/zh/docs/database/",
      databaseOverview: "https://docs.tiangong.earth/zh/docs/database/overview/",
      databaseProduction: "https://docs.tiangong.earth/zh/docs/database/production/",
      modelingRules: "https://docs.tiangong.earth/zh/docs/database/modeling-rules/",
      dataQuality: "https://docs.tiangong.earth/zh/docs/database/data-quality/",
      databaseModeling: "https://docs.tiangong.earth/zh/docs/database/modeling/",
      supplyMarkets: "https://docs.tiangong.earth/zh/docs/database/supply-markets/",
      lciaMethods: "https://docs.tiangong.earth/zh/docs/database/lcia-methods/",
      generatedData: "https://docs.tiangong.earth/zh/docs/database/generated-data/",
      readingDataset: "https://docs.tiangong.earth/zh/docs/database/reading-a-dataset/",
      versionsCitation: "https://docs.tiangong.earth/zh/docs/database/versions-citation/",
      databaseComparison: "https://docs.tiangong.earth/zh/docs/database/comparison/",
      databaseGlossary: "https://docs.tiangong.earth/zh/docs/database/glossary/",
    });
  });
  it("keeps actual English, German and French documents while linking to PCR's published English edition", () => {
    for (const locale of ["en", "de", "fr"] as const) {
      const links = publicResources(locale);
      expect(links.docs).toBe(`https://docs.tiangong.earth/${locale}/`);
      expect(links.dataGuide).toBe(
        `https://docs.tiangong.earth/${locale}/docs/user-guide/data-use/`,
      );
      expect(links.databaseDocs).toBe(`https://docs.tiangong.earth/${locale}/docs/database/`);
      expect(links.databaseOverview).toBe(
        `https://docs.tiangong.earth/${locale}/docs/database/overview/`,
      );
      expect(links.databaseProduction).toBe(
        `https://docs.tiangong.earth/${locale}/docs/database/production/`,
      );
      expect(links.modelingRules).toBe(
        `https://docs.tiangong.earth/${locale}/docs/database/modeling-rules/`,
      );
      expect(links.dataQuality).toBe(
        `https://docs.tiangong.earth/${locale}/docs/database/data-quality/`,
      );
      expect(links.databaseModeling).toBe(
        `https://docs.tiangong.earth/${locale}/docs/database/modeling/`,
      );
      expect(links.supplyMarkets).toBe(
        `https://docs.tiangong.earth/${locale}/docs/database/supply-markets/`,
      );
      expect(links.lciaMethods).toBe(
        `https://docs.tiangong.earth/${locale}/docs/database/lcia-methods/`,
      );
      expect(links.generatedData).toBe(
        `https://docs.tiangong.earth/${locale}/docs/database/generated-data/`,
      );
      expect(links.readingDataset).toBe(
        `https://docs.tiangong.earth/${locale}/docs/database/reading-a-dataset/`,
      );
      expect(links.versionsCitation).toBe(
        `https://docs.tiangong.earth/${locale}/docs/database/versions-citation/`,
      );
      expect(links.databaseComparison).toBe(
        `https://docs.tiangong.earth/${locale}/docs/database/comparison/`,
      );
      expect(links.databaseGlossary).toBe(
        `https://docs.tiangong.earth/${locale}/docs/database/glossary/`,
      );
      expect(links.pcr).toBe("https://pcr.tiangong.earth/en/");
      expect(links.prismHome).toBe("https://prism.tiangong.earth/en/");
      expect(links.prismDatabaseComparison).toBe(
        "https://prism.tiangong.earth/en/docs/book/lca-database-landscape-and-history/",
      );
    }
  });
  it("preserves the independent public distribution node for every locale", () => {
    for (const locale of locales)
      expect(publicResources(locale).lcdn).toBe("https://lcdn.tiangong.earth/");
  });
});
