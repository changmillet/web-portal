import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { tiangongRepresentativeProcessExamples } from "../../src/features/catalog/database-guide-examples";
import { locales } from "../../src/i18n/routing";
import { publicResources } from "../../src/lib/public-resources";
import { readSiteId } from "../../src/sites/config";
import { lifeCycleInitiativeUrl } from "../../src/sites/atlas/information";
import { siteMessages } from "../../src/sites/messages";
import en from "../../src/i18n/messages/en.json" with { type: "json" };
import zh from "../../src/i18n/messages/zh-CN.json" with { type: "json" };
import de from "../../src/i18n/messages/de.json" with { type: "json" };
import fr from "../../src/i18n/messages/fr.json" with { type: "json" };

const dictionaries = { "zh-CN": zh, en, de, fr };
const site = readSiteId();
const expectedOrganizationSameAs = [
  "https://github.com/tiangong-lca",
  "https://prism.tiangong.earth/",
  "https://docs.tiangong.earth/",
  "https://tidas.tiangong.earth/",
  "https://pcr.tiangong.earth/",
  "https://lcdn.tiangong.earth/",
];

function extractJsonLdBlocks(html: string): Array<Record<string, unknown>> {
  const blocks: Array<Record<string, unknown>> = [];
  for (const match of html.matchAll(
    /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gu,
  )) {
    if (match[1]) blocks.push(JSON.parse(match[1]) as Record<string, unknown>);
  }
  return blocks;
}

for (const locale of locales) {
  test(`database guide provides real public entry points and readable ${locale} content`, async ({
    page,
    request,
  }, testInfo) => {
    const origin =
      testInfo.project.use.baseURL ?? `http://127.0.0.1:${process.env.PORTAL_E2E_PORT ?? "4317"}`;
    const messages = siteMessages(dictionaries[locale], locale, site);
    const {
      DatabaseGuide: text,
      Methodology: methodology,
      Common: common,
      BrandHome: brandHome,
      Browse: browse,
    } = messages;
    const resources = publicResources(locale);
    const response = await request.get(`/${locale}/lca-database`);
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain(text.title);
    expect(html).toContain(`/${locale}/browse/process`);
    expect(
      html.match(/<meta\s+name="applicable-device"\s+content="pc,mobile"\s*\/?>/gu),
    ).toHaveLength(1);

    const databaseJsonLdBlocks = extractJsonLdBlocks(html);
    expect(databaseJsonLdBlocks).toHaveLength(1);
    const databaseGraph = (databaseJsonLdBlocks[0]?.["@graph"] ?? []) as Array<
      Record<string, unknown>
    >;
    const breadcrumb = databaseGraph.find((node) => node["@type"] === "BreadcrumbList");
    const webpage = databaseGraph.find((node) => node["@type"] === "WebPage");
    expect(breadcrumb).toEqual({
      "@type": "BreadcrumbList",
      "@id": `${origin}/${locale}/lca-database#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: common.home, item: `${origin}/${locale}` },
        {
          "@type": "ListItem",
          position: 2,
          name: text.title,
          item: `${origin}/${locale}/lca-database`,
        },
      ],
    });
    expect(webpage).toMatchObject({
      "@type": "WebPage",
      "@id": `${origin}/${locale}/lca-database#webpage`,
      url: `${origin}/${locale}/lca-database`,
      name: text.title,
      description: text.description,
      inLanguage: locale,
      isPartOf: { "@id": `${origin}/#website` },
    });

    if (site === "tiangong") {
      expect(html).toContain("https://lcdn.tiangong.earth/");
      expect(html).toContain(resources.databaseDocs);
      expect(html).toContain(resources.prismHome);
      expect(html).toContain(resources.prismDatabaseComparison);
      for (const example of tiangongRepresentativeProcessExamples) {
        expect(html).toContain(`/${locale}/process/${example.id}@${example.version}`);
      }
      expect(webpage?.publisher).toEqual({ "@id": `${origin}/#organization` });
      const mentions = (webpage?.mentions ?? []) as Array<Record<string, unknown>>;
      expect(mentions).toHaveLength(tiangongRepresentativeProcessExamples.length);
      for (const [index, example] of tiangongRepresentativeProcessExamples.entries()) {
        const dataset = mentions[index]!;
        expect(dataset["@type"]).toBe("Dataset");
        expect(dataset.url).toBe(`${origin}/${locale}/process/${example.id}`);
        expect(dataset.identifier).toBe(`${example.id}@${example.version}`);
        expect(dataset.version).toBe(example.version);
        expect(dataset.isAccessibleForFree).toBe(true);
        expect(typeof dataset.description).toBe("string");
        const desc = typeof dataset.description === "string" ? dataset.description : "";
        expect(desc.length).toBeGreaterThanOrEqual(50);
        expect(desc.length).toBeLessThanOrEqual(5000);
      }
    } else {
      expect(html).not.toContain("prism.tiangong.earth");
      expect(html).not.toContain("lcdn.tiangong.earth");
      const serialized = JSON.stringify(databaseJsonLdBlocks);
      expect(serialized).not.toContain('"@type":"Dataset"');
      expect(serialized).not.toContain('"@type":"Organization"');
      expect(serialized).not.toMatch(/#organization|tiangong|天工|prism|lcdn/iu);
      expect(webpage?.publisher).toBeUndefined();
      expect(webpage?.mentions).toBeUndefined();
    }

    const homeResponse = await request.get(`/${locale}`);
    expect(homeResponse.status()).toBe(200);
    const homeHtml = await homeResponse.text();
    expect(
      homeHtml.match(/<meta\s+name="applicable-device"\s+content="pc,mobile"\s*\/?>/gu),
    ).toHaveLength(1);
    expect(homeHtml).toContain(`/${locale}/lca-database`);
    if (site === "tiangong") {
      expect(homeHtml).toContain(brandHome.databaseAction);
      expect(homeHtml).toContain(`href="${resources.prismHome}"`);
      expect(homeHtml).toContain(common.prismResource);
    } else {
      expect(homeHtml).not.toContain("prism.tiangong.earth");
    }

    for (const dimension of ["process", "flow", "region"] as const) {
      const browseResponse = await request.get(`/${locale}/browse/${dimension}`);
      expect(browseResponse.status()).toBe(200);
      const browseHtml = await browseResponse.text();
      expect(browseHtml).toContain(`/${locale}/lca-database`);
      expect(browseHtml).toContain(browse.databaseGuideLink);
    }
    const methodologyResponse = await request.get(`/${locale}/methodology`);
    expect(methodologyResponse.status()).toBe(200);
    const methodologyHtml = await methodologyResponse.text();
    if (site === "tiangong") {
      expect(methodologyHtml).toContain(methodology.deepDocs);
      expect(methodologyHtml).toContain(resources.supplyMarkets);
      expect(methodologyHtml).toContain(resources.modelingRules);
      expect(methodologyHtml).toContain(resources.dataQuality);
      expect(methodologyHtml).toContain(resources.lciaMethods);
      expect(methodologyHtml).toContain(resources.readingDataset);
    } else {
      expect(methodologyHtml).not.toContain('id="deep-docs"');
      expect(methodologyHtml).not.toContain("docs.tiangong.earth");
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${locale}/lca-database`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(text.title);
    const expectedBrand =
      site === "atlas" ? "Atlas" : locale === "zh-CN" ? "天工 LCA" : "TianGong LCA";
    await expect(page).toHaveTitle(`${text.title} · ${expectedBrand}`);
    await expect(page.locator('head meta[name="applicable-device"]')).toHaveCount(1);
    await expect(page.locator('head meta[name="applicable-device"]')).toHaveAttribute(
      "content",
      "pc,mobile",
    );

    if (site === "tiangong") {
      await expect(
        page.getByRole("link", { name: text.databaseDocsAction, exact: true }),
      ).toHaveAttribute("href", resources.databaseDocs);
      await expect(
        page.getByRole("link", { name: text.prismComparisonAction, exact: true }),
      ).toHaveAttribute("href", resources.prismDatabaseComparison);
      await expect(
        page
          .getByRole("navigation", { name: text.resourcesTitle })
          .getByRole("link", { name: common.prismResource, exact: true }),
      ).toHaveAttribute("href", resources.prismHome);
      await expect(
        page
          .getByRole("contentinfo")
          .getByRole("link", { name: common.prismResource, exact: true }),
      ).toHaveAttribute("href", resources.prismHome);
      const examplesRegion = page.getByRole("region", { name: text.examplesTitle });
      await expect(examplesRegion.getByRole("article")).toHaveCount(
        tiangongRepresentativeProcessExamples.length,
      );
      for (const example of tiangongRepresentativeProcessExamples) {
        const exampleLink = examplesRegion
          .locator(`a[href="/${locale}/process/${example.id}@${example.version}"]`)
          .first();
        await expect(exampleLink).toBeVisible();
        await expect(exampleLink).not.toHaveAttribute("rel", /nofollow/);
      }
      await expect(
        page.getByRole("link", { name: text.distributionAction, exact: true }),
      ).toHaveAttribute("href", "https://lcdn.tiangong.earth/");
    } else {
      await expect(
        page.getByRole("contentinfo").getByRole("link", { name: /Life Cycle Initiative/u }),
      ).toHaveAttribute("href", lifeCycleInitiativeUrl);
      await expect(page.locator('a[href*="prism.tiangong.earth"]')).toHaveCount(0);
    }

    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      new RegExp(`/${locale}/lca-database$`),
    );
    for (const alternate of locales) {
      await expect(page.locator(`link[rel="alternate"][hreflang="${alternate}"]`)).toHaveAttribute(
        "href",
        new RegExp(`/${alternate}/lca-database$`),
      );
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    ).toBe(true);
    const accessibility = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await page
      .getByRole("combobox", { name: dictionaries[locale].Common.theme, exact: true })
      .click();
    await page
      .getByRole("option", { name: dictionaries[locale].Common.themeDark, exact: true })
      .click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(
      page.getByRole("listbox", { name: dictionaries[locale].Common.theme, exact: true }),
    ).not.toBeVisible();
    await page.evaluate(async () => {
      await Promise.allSettled(
        document
          .getAnimations()
          .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
          .map((animation) => animation.finished),
      );
    });
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
  });
}

test("database discovery works without JavaScript and site identity does not replace dataset metadata", async ({
  browser,
  request,
}, testInfo) => {
  const origin =
    testInfo.project.use.baseURL ?? `http://127.0.0.1:${process.env.PORTAL_E2E_PORT ?? "4317"}`;
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: origin,
  });
  try {
    const page = await context.newPage();
    for (const locale of locales) {
      const text = siteMessages(dictionaries[locale], locale, site).DatabaseGuide;
      await page.goto(`/${locale}/lca-database`);
      const main = page.getByRole("main");
      for (const content of [
        text.definitionBody,
        text.inventoryBody,
        text.impactBody,
        text.factorBody,
      ]) {
        await expect(main.getByText(content, { exact: true })).toBeVisible();
      }
      await expect(main.getByRole("link", { name: text.checkAction, exact: true })).toHaveAttribute(
        "href",
        `/${locale}/methodology`,
      );
      await expect(main.getByRole("link", { name: text.citeAction, exact: true })).toHaveAttribute(
        "href",
        `/${locale}/collections`,
      );
    }
    const enMessages = siteMessages(en, "en", site);
    await page.goto("/en/lca-database");
    await page
      .getByRole("link", { name: enMessages.DatabaseGuide.processAction, exact: true })
      .click();
    await expect(page).toHaveURL(/\/en\/browse\/process$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const browseGuideLink = page
      .getByRole("main")
      .getByRole("link", { name: enMessages.Browse.databaseGuideLink, exact: true });
    await expect(browseGuideLink).toHaveAttribute("href", "/en/lca-database");
    await expect(browseGuideLink).not.toHaveAttribute("rel", /nofollow/);
    await browseGuideLink.click();
    await expect(page).toHaveURL(/\/en\/lca-database$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      enMessages.DatabaseGuide.title,
    );
  } finally {
    await context.close();
  }
  const home = await (await request.get("/en")).text();
  const homeJsonLd = extractJsonLdBlocks(home);
  expect(homeJsonLd).toHaveLength(1);
  const homeGraph = (homeJsonLd[0]?.["@graph"] ?? []) as Array<Record<string, unknown>>;
  expect(homeGraph.some((node) => node["@type"] === "WebSite")).toBe(true);
  if (site === "tiangong") {
    const organization = homeGraph.find((node) => node["@type"] === "Organization");
    const website = homeGraph.find((node) => node["@type"] === "WebSite");
    expect(organization).toEqual({
      "@type": "Organization",
      "@id": `${origin}/#organization`,
      name: "TianGong Initiative",
      alternateName: "天工计划",
      url: origin,
      sameAs: expectedOrganizationSameAs,
    });
    expect(website?.publisher).toEqual({ "@id": `${origin}/#organization` });
  } else {
    expect(homeGraph.some((node) => node["@type"] === "Organization")).toBe(false);
    expect(JSON.stringify(homeJsonLd)).not.toContain("sameAs");
    expect(JSON.stringify(homeJsonLd)).not.toContain("#organization");
  }
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const locale of locales) expect(sitemap).toContain(`/${locale}/lca-database`);
});
