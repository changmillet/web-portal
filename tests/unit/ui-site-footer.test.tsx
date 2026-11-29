import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import de from "@/i18n/messages/de.json";
import en from "@/i18n/messages/en.json";
import fr from "@/i18n/messages/fr.json";
import zh from "@/i18n/messages/zh-CN.json";
import { locales } from "@/i18n/routing";
import { publicResources } from "@/lib/public-resources";

vi.mock("next-intl/server", () => ({
  getTranslations:
    async ({ namespace, locale = "en" }: { namespace: string; locale?: string }) =>
    (key: string) => {
      const dictionaries: Record<string, typeof en> = { "zh-CN": zh, en, de, fr };
      const value = (dictionaries[locale] as Record<string, Record<string, unknown>>)[namespace]?.[
        key
      ];
      if (typeof value !== "string") {
        throw new Error(`Missing test translation: ${namespace}.${key}`);
      }
      return value;
    },
}));

import { AtlasFooter } from "@/sites/atlas/shell";
import { lifeCycleInitiativeUrl } from "@/sites/atlas/information";
import { TiangongFooter } from "@/sites/tiangong/site-footer";

const dictionaries = { "zh-CN": zh, en, de, fr } as const;

afterEach(cleanup);

describe("global site footers and sibling links", () => {
  it.each(locales)(
    "renders Prism alongside Docs, TIDAS, PCR and LCDN in TiangongFooter for %s",
    async (locale) => {
      const common = dictionaries[locale].Common;
      const resources = publicResources(locale);

      render(await TiangongFooter({ locale }));

      const prismLink = screen.getByRole("link", { name: common.prismResource });
      expect(prismLink).toHaveAttribute(
        "href",
        locale === "zh-CN" ? "https://prism.tiangong.earth/" : "https://prism.tiangong.earth/en/",
      );
      expect(prismLink.getAttribute("href")).not.toContain("/zh/");

      for (const [key, expectedHref] of [
        ["docs", resources.docs],
        ["tidas", resources.tidas],
        ["pcr", resources.pcr],
        ["lcdn", resources.lcdn],
      ] as const) {
        expect(screen.getByRole("link", { name: common[`${key}Resource`] })).toHaveAttribute(
          "href",
          expectedHref,
        );
      }

      expect(screen.getByRole("link", { name: common.externalLcaAction })).toHaveAttribute(
        "href",
        "https://lca.tiangong.earth",
      );
    },
  );

  it.each(locales)(
    "keeps AtlasFooter isolated from TianGong sibling links in %s",
    async (locale) => {
      const { container } = render(await AtlasFooter({ locale }));

      expect(container.textContent).not.toMatch(/tiangong|天工|prism|tidas|lcdn/iu);
      expect(container.querySelectorAll('a[href*="tiangong"]')).toHaveLength(0);
      expect(container.querySelectorAll('a[href*="prism"]')).toHaveLength(0);
      expect(screen.getByRole("link", { name: /UNEP · Life Cycle Initiative/u })).toHaveAttribute(
        "href",
        lifeCycleInitiativeUrl,
      );
    },
  );
});
