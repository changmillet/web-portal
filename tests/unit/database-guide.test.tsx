import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { DatabaseGuide } from "@/features/catalog/database-guide";
import {
  localizedExampleField,
  tiangongRepresentativeProcessExamples,
} from "@/features/catalog/database-guide-examples";
import { localePath, locales } from "@/i18n/routing";
import { publicResources } from "@/lib/public-resources";
import { publicCatalogSummarySchema } from "@/server/contracts/portal";
import { siteMessages } from "@/sites/messages";
import fixture from "../fixtures/portal/catalog-v1.json";
import { dictionaries } from "../../.storybook/fixtures";

const summary = publicCatalogSummarySchema.parse(fixture.catalogSummary);

describe("DatabaseGuide (web-portal#212)", () => {
  afterEach(cleanup);

  it.each(locales)(
    "renders representative verifiable examples and Prism links for TianGong in %s",
    (locale) => {
      const messages = dictionaries[locale];
      const resources = publicResources(locale);
      render(
        <DatabaseGuide
          site="tiangong"
          locale={locale}
          labels={messages.DatabaseGuide}
          common={messages.Common}
          summary={summary}
        />,
      );

      expect(
        screen.getByRole("link", { name: messages.DatabaseGuide.prismComparisonAction }),
      ).toHaveAttribute("href", resources.prismDatabaseComparison);

      const resourceNav = screen.getByRole("navigation", {
        name: messages.DatabaseGuide.resourcesTitle,
      });
      expect(
        within(resourceNav).getByRole("link", { name: messages.Common.prismResource }),
      ).toHaveAttribute("href", resources.prismHome);

      const examplesSection = screen.getByRole("region", {
        name: messages.DatabaseGuide.examplesTitle,
      });
      const cards = within(examplesSection).getAllByRole("article");
      expect(cards).toHaveLength(tiangongRepresentativeProcessExamples.length);

      for (const example of tiangongRepresentativeProcessExamples) {
        const expectedHref = localePath(locale, `process/${example.id}@${example.version}`);
        const expectedTitle = localizedExampleField(example.title, locale);
        const titleLink = within(examplesSection).getByRole("link", { name: expectedTitle });
        expect(titleLink).toHaveAttribute("href", expectedHref);
        expect(titleLink).not.toHaveAttribute("rel", /nofollow/);
        expect(examplesSection).toHaveTextContent(`v${example.version}`);
        expect(examplesSection).toHaveTextContent(example.referenceYear);
        expect(examplesSection).toHaveTextContent(example.functionalUnit);
      }
    },
  );

  it.each(locales)(
    "excludes TianGong dataset examples and Prism links on Atlas in %s",
    (locale) => {
      const messages = siteMessages(dictionaries[locale], locale, "atlas");
      const { container } = render(
        <DatabaseGuide
          site="atlas"
          locale={locale}
          labels={messages.DatabaseGuide}
          common={messages.Common}
          summary={summary}
        />,
      );

      expect(container.textContent).not.toMatch(/tiangong|天工|prism|LCDN|\bGLAD\b/i);
      expect(container.querySelectorAll('a[href*="tiangong"]')).toHaveLength(0);
      expect(container.querySelectorAll('a[href*="prism"]')).toHaveLength(0);
      for (const example of tiangongRepresentativeProcessExamples) {
        expect(container.querySelector(`a[href*="${example.id}"]`)).toBeNull();
      }
    },
  );

  it("keeps catalog guidance and representative examples available when counts are unavailable", () => {
    const messages = dictionaries.en;
    render(
      <DatabaseGuide
        site="tiangong"
        locale="en"
        labels={messages.DatabaseGuide}
        common={messages.Common}
        summary={null}
      />,
    );

    expect(screen.getByText(messages.DatabaseGuide.countsUnavailable)).toBeVisible();
    expect(
      screen.getByRole("region", { name: messages.DatabaseGuide.examplesTitle }),
    ).toBeVisible();
  });
});
