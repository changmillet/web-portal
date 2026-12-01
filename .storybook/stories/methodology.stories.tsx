import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { MethodologyOverview } from "@/features/catalog/methodology-overview";
import { publicResources } from "@/lib/public-resources";
import { siteMessages } from "@/sites/messages";
import { dictionaries, mobileGlobals, storyLocale } from "../fixtures";

const meta = {
  title: "Catalog/Data guide",
  component: MethodologyOverview,
  args: {
    site: "tiangong",
    locale: "zh-CN",
    labels: dictionaries["zh-CN"].Methodology,
  },
  parameters: { pageLayout: true },
  tags: ["!autodocs"],
  render: (args, { globals }) => {
    const locale = storyLocale(globals);
    const site = args.site ?? "tiangong";
    return (
      <MethodologyOverview
        site={site}
        locale={locale}
        labels={siteMessages(dictionaries[locale], locale, site).Methodology}
      />
    );
  },
} satisfies Meta<typeof MethodologyOverview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Overview: Story = {
  play: async ({ args, canvas, canvasElement, globals }) => {
    const locale = storyLocale(globals);
    const site = args.site ?? "tiangong";
    const m = siteMessages(dictionaries[locale], locale, site).Methodology;
    const link = canvas.getByRole("link", { name: m.provenance });
    await expect(link).toHaveAttribute("href", "#provenance");
    await expect(canvas.getByRole("heading", { name: m.provenance })).toBeVisible();
    const resources = publicResources(locale);
    await expect(canvas.getByRole("link", { name: m.deepDocs })).toHaveAttribute(
      "href",
      "#deep-docs",
    );
    await expect(canvas.getByRole("link", { name: m.deepDocsHub })).toHaveAttribute(
      "href",
      resources.databaseDocs,
    );
    await expect(canvas.getByRole("link", { name: m.deepDocsSupplyMarkets })).toHaveAttribute(
      "href",
      resources.supplyMarkets,
    );
    await expect(canvas.getByRole("link", { name: m.deepDocsModelingRules })).toHaveAttribute(
      "href",
      resources.modelingRules,
    );
    await expect(canvas.getByRole("link", { name: m.deepDocsDataQuality })).toHaveAttribute(
      "href",
      resources.dataQuality,
    );
    await expect(canvas.getByRole("link", { name: m.deepDocsLciaMethods })).toHaveAttribute(
      "href",
      resources.lciaMethods,
    );
    await expect(canvas.getByRole("link", { name: m.deepDocsReadingDataset })).toHaveAttribute(
      "href",
      resources.readingDataset,
    );
    await expect(canvasElement.querySelectorAll('a[href*="docs.tiangong.earth"]')).toHaveLength(13);
  },
};
export const MobileGerman: Story = { globals: { ...mobileGlobals, locale: "de" } };
export const DarkFrench: Story = { globals: { theme: "dark", locale: "fr" } };
export const AtlasEnglish: Story = {
  args: { site: "atlas" },
  globals: { site: "atlas", locale: "en" },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).not.toMatch(/tiangong|天工|LCDN|\bGLAD\b/i);
    await expect(canvasElement.querySelectorAll('a[href*="tiangong"]')).toHaveLength(0);
    await expect(canvasElement.querySelector("#deep-docs")).toBeNull();
  },
};
