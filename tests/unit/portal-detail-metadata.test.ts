import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clampMetadataText,
  datasetOverviewDescription,
  datasetOverviewLocaleSeo,
  datasetOverviewTitle,
  detailSubpageDescription,
  maximumMetaDescriptionLength,
} from "@/features/catalog/detail-metadata";
import {
  availableDatasetLocales,
  hasNativeLocaleText,
  matchNativePortalLocale,
} from "@/features/catalog/map-public-data";
import en from "@/i18n/messages/en.json";
import de from "@/i18n/messages/de.json";
import fr from "@/i18n/messages/fr.json";
import zh from "@/i18n/messages/zh-CN.json";
import { locales, type PortalLocale } from "@/i18n/routing";
import { publicDatasetEnvelopeSchema, type PublicDatasetEnvelope } from "@/server/contracts/portal";
import fixture from "../fixtures/portal/catalog-v1.json";

const resolveDataset = vi.hoisted(() =>
  vi.fn<(kind: "process" | "flow") => Promise<PublicDatasetEnvelope>>(),
);
const dictionaries = { en, de, fr, "zh-CN": zh };

vi.mock("@/features/catalog/resolve-public-dataset", () => ({
  resolvePublicDataset: resolveDataset,
}));
vi.mock("@/server/data/catalog", () => ({
  listPublicProcessExchanges: vi.fn<() => void>(),
  listPublicDatasetVersions: vi.fn<() => void>(),
}));
vi.mock("@/server/lcia/client", () => ({ queryPublishedLcia: vi.fn<() => void>() }));
vi.mock("next-intl/server", () => ({
  getTranslations:
    async ({ locale }: { locale: PortalLocale }) =>
    (key: keyof typeof en.Detail) =>
      dictionaries[locale].Detail[key],
}));

import { generateMetadata as processOverview } from "@/app/[locale]/process/[ref]/page";
import { generateMetadata as flowOverview } from "@/app/[locale]/flow/[ref]/page";
import { generateMetadata as method } from "@/app/[locale]/process/[ref]/method/page";
import { generateMetadata as exchanges } from "@/app/[locale]/process/[ref]/exchanges/page";
import { generateMetadata as lcia } from "@/app/[locale]/process/[ref]/lcia/page";
import { generateMetadata as quality } from "@/app/[locale]/process/[ref]/quality/page";
import { generateMetadata as provenance } from "@/app/[locale]/process/[ref]/provenance/page";
import { generateMetadata as processVersions } from "@/app/[locale]/process/[ref]/versions/page";
import { generateMetadata as flowVersions } from "@/app/[locale]/flow/[ref]/versions/page";

function dataset(kind: "process" | "flow" = "process"): PublicDatasetEnvelope {
  return publicDatasetEnvelopeSchema.parse(
    kind === "process" ? fixture.datasetProcess : fixture.datasetFlow,
  );
}

function description(record: PublicDatasetEnvelope, locale: PortalLocale = "en"): string {
  const t = dictionaries[locale].Detail;
  return detailSubpageDescription({
    dataset: record,
    description: t.methodDescription,
    locale,
    title: t.methodTitle,
    versionLabel: t.currentVersion,
  });
}

afterEach(() => vi.unstubAllEnvs());

describe("authored identity in detail descriptions", () => {
  for (const locale of locales) {
    it(`uses the actual localized name and version in ${locale}`, () => {
      const record = dataset();
      record.metadata.names = locales.map((language) => ({
        language,
        value: `Name for ${language}`,
      }));
      const text = description(record, locale);

      expect(text).toContain(`Name for ${locale}`);
      expect(text).toContain(`${dictionaries[locale].Detail.currentVersion}: 01.00.000`);
      expect(text).toContain(dictionaries[locale].Detail.methodTitle);
      expect(text).toContain(dictionaries[locale].Detail.methodDescription);
      expect(text).not.toContain(record.key.id);
    });
  }

  it("preserves the marked authored-language fallback", () => {
    const record = dataset();
    record.metadata.names = [{ language: "en", value: "Electricity" }];

    expect(description(record, "fr")).toContain("Electricity [en]");
    expect(description(record, "fr")).toContain(fr.Detail.methodDescription);
  });

  it("keeps same-language regional names unmarked and undetermined names unchanged", () => {
    const record = dataset();
    record.metadata.names = [{ language: "en-GB", value: "Electricity" }];
    expect(description(record)).toContain(" · Electricity · ");
    record.metadata.names = [{ language: "und", value: "Authored name" }];
    expect(description(record, "de")).toContain(" · Authored name · ");
    expect(description(record, "de")).not.toContain("[und]");
  });

  it("omits missing or blank names instead of manufacturing identity from a UUID", () => {
    const record = dataset();
    for (const names of [[], [{ language: "en", value: " \n\t " }]]) {
      record.metadata.names = names;
      expect(description(record)).toBe(
        `${en.Detail.methodTitle} · ${en.Detail.currentVersion}: 01.00.000. ${en.Detail.methodDescription}`,
      );
      expect(description(record)).not.toContain(record.key.id);
      expect(description(record)).not.toContain("undefined");
    }
  });

  it("distinguishes names and exact versions without changing authored values", () => {
    const first = dataset();
    const second = dataset();
    second.metadata.names = [{ language: "en", value: "Different process" }];
    expect(description(second)).not.toBe(description(first));
    const nextVersion = dataset();
    nextVersion.key.version = "01.01.000";
    expect(description(nextVersion)).not.toBe(description(first));
    expect(description(nextVersion)).toContain("01.01.000");
  });
});

describe("detail route metadata integration", () => {
  beforeEach(() => {
    vi.stubEnv("PORTAL_PUBLIC_INDEXING", "enabled");
    vi.stubEnv("SITE_URL", "https://portal.example");
    resolveDataset.mockImplementation(async (kind: "process" | "flow") => dataset(kind));
  });

  const pages = [
    ["process", "method", method],
    ["process", "exchanges", exchanges],
    ["process", "lcia", lcia],
    ["process", "quality", quality],
    ["process", "provenance", provenance],
    ["process", "versions", processVersions],
    ["flow", "versions", flowVersions],
  ] as const;

  for (const [kind, tab, generate] of pages) {
    it(`describes ${kind}/${tab} as noindex,follow on both unversioned and exact-version routes`, async () => {
      for (const locale of locales) {
        const record = dataset(kind);
        for (const ref of [record.key.id, `${record.key.id}@${record.key.version}`]) {
          const page = await generate({
            params: Promise.resolve({ locale, ref }),
            searchParams: Promise.resolve({}),
          });

          expect(page.description).toContain(dictionaries[locale].Detail.currentVersion);
          expect(page.description).toContain(record.key.version);
          expect(page.description).not.toContain(record.key.id);
          expect(page.openGraph?.description).toBe(page.description);
          expect(page.alternates?.canonical).toBe(`/${locale}/${kind}/${ref}/${tab}`);
          expect(page.alternates?.languages).toEqual({
            "zh-CN": `/zh-CN/${kind}/${ref}/${tab}`,
            en: `/en/${kind}/${ref}/${tab}`,
            de: `/de/${kind}/${ref}/${tab}`,
            fr: `/fr/${kind}/${ref}/${tab}`,
            "x-default": `/en/${kind}/${ref}/${tab}`,
          });
          expect(page.robots).toEqual({ index: false, follow: true });
        }
      }
    });
  }

  it("describes known unavailable capabilities without promising amounts or results", async () => {
    const record = dataset();
    record.capabilities.exchangesVisible = false;
    record.capabilities.lciaVisible = false;
    resolveDataset.mockResolvedValue(record);
    const props = {
      params: Promise.resolve({ locale: "en", ref: `${record.key.id}@${record.key.version}` }),
      searchParams: Promise.resolve({}),
    };
    const inputs = await exchanges(props);
    const impacts = await lcia(props);

    expect(inputs.description).toContain(en.Detail.exchangesEmpty);
    expect(inputs.description).not.toContain(en.Detail.exchangesDescription);
    expect(impacts.description).toContain(en.Detail.lciaUnavailable);
    expect(impacts.description).not.toContain(en.Detail.lciaDescription);
    expect(inputs.robots).toEqual({ index: false, follow: true });
    expect(impacts.robots).toEqual({ index: false, follow: true });
  });

  it("keeps sub-pages noindex,follow across cursor and global indexing switches", async () => {
    const record = dataset();
    const params = Promise.resolve({ locale: "en", ref: `${record.key.id}@${record.key.version}` });
    for (const generate of [exchanges, lcia, processVersions]) {
      const page = await generate({ params, searchParams: Promise.resolve({ cursor: "opaque" }) });
      expect(page.robots).toEqual({ index: false, follow: true });
    }
    vi.stubEnv("PORTAL_PUBLIC_INDEXING", "disabled");
    expect((await method({ params, searchParams: Promise.resolve({}) })).robots).toEqual({
      index: false,
      follow: true,
    });
  });
});

describe("strict native dataset locale detection (D2 + C1)", () => {
  it("maps BCP-47 tags strictly without cross-locale fallback and ignores blanks or und", () => {
    expect(matchNativePortalLocale("zh")).toBe("zh-CN");
    expect(matchNativePortalLocale("zh-CN")).toBe("zh-CN");
    expect(matchNativePortalLocale("zh-Hans")).toBe("zh-CN");
    expect(matchNativePortalLocale("en")).toBe("en");
    expect(matchNativePortalLocale("en-GB")).toBe("en");
    expect(matchNativePortalLocale("de-AT")).toBe("de");
    expect(matchNativePortalLocale("fr-CA")).toBe("fr");
    expect(matchNativePortalLocale("und")).toBeUndefined();
    expect(matchNativePortalLocale("ja")).toBeUndefined();

    expect(hasNativeLocaleText([{ language: "en", value: "   " }], "en")).toBe(false);
    expect(hasNativeLocaleText([{ language: "en", value: "Electricity" }], "de")).toBe(false);
    expect(hasNativeLocaleText([{ language: "de-DE", value: "Strom" }], "de")).toBe(true);
  });

  it("derives availableDatasetLocales from authored names and generalComment in canonical order", () => {
    const bilingual = dataset();
    bilingual.metadata.names = [
      { language: "en", value: "Electricity" },
      { language: "zh", value: "电力" },
    ];
    bilingual.metadata.generalComment = [{ language: "de-DE", value: "   " }];
    expect(availableDatasetLocales(bilingual)).toEqual(["zh-CN", "en"]);

    const commentOnlyLocale = dataset("flow");
    commentOnlyLocale.metadata.names = [{ language: "en", value: "Carbon dioxide" }];
    commentOnlyLocale.metadata.generalComment = [
      { language: "fr-FR", value: "Dioxyde de carbone" },
    ];
    expect(availableDatasetLocales(commentOnlyLocale)).toEqual(["en", "fr"]);

    const undeterminedOnly = dataset();
    undeterminedOnly.metadata.names = [{ language: "und", value: "Sample" }];
    undeterminedOnly.metadata.generalComment = [];
    expect(availableDatasetLocales(undeterminedOnly)).toEqual([]);
  });
});

describe("overview detail canonical consolidation and language truthfulness (D1 + D2 + C1)", () => {
  beforeEach(() => {
    vi.stubEnv("PORTAL_PUBLIC_INDEXING", "enabled");
    vi.stubEnv("SITE_URL", "https://portal.example");
  });

  it("consolidates untranslated de/fr and versioned URLs to unversioned canonicals on bilingual zh-CN+en datasets (D1 + D2)", async () => {
    const record = dataset("process");
    record.metadata.names = [
      { language: "zh-CN", value: "中压电力" },
      { language: "en", value: "Electricity, medium voltage" },
    ];
    record.metadata.generalComment = [
      { language: "zh-CN", value: "中国中压电网供电生命周期过程数据集说明。" },
      { language: "en", value: "Medium-voltage electricity supply from the public grid mix." },
    ];
    resolveDataset.mockResolvedValue(record);
    const id = record.key.id;
    const versionedRef = `${record.key.id}@${record.key.version}`;

    const zhPage = await processOverview({
      params: Promise.resolve({ locale: "zh-CN", ref: id }),
      searchParams: Promise.resolve({}),
    });
    const enPage = await processOverview({
      params: Promise.resolve({ locale: "en", ref: id }),
      searchParams: Promise.resolve({}),
    });
    const dePage = await processOverview({
      params: Promise.resolve({ locale: "de", ref: id }),
      searchParams: Promise.resolve({}),
    });
    const frPage = await processOverview({
      params: Promise.resolve({ locale: "fr", ref: id }),
      searchParams: Promise.resolve({}),
    });

    const expectedCluster = {
      "zh-CN": `/zh-CN/process/${id}`,
      en: `/en/process/${id}`,
      "x-default": `/en/process/${id}`,
    };
    expect(zhPage.robots).toEqual({ index: true, follow: true });
    expect(zhPage.alternates?.canonical).toBe(`/zh-CN/process/${id}`);
    expect(zhPage.alternates?.languages).toEqual(expectedCluster);

    expect(enPage.robots).toEqual({ index: true, follow: true });
    expect(enPage.alternates?.canonical).toBe(`/en/process/${id}`);
    expect(enPage.alternates?.languages).toEqual(expectedCluster);

    // D2: keep indexable (no noindex conflict with cross-locale canonical), point canonical to
    // unversioned /en, and omit hreflang so untranslated locales never leak into the cluster.
    for (const untranslated of [dePage, frPage]) {
      expect(untranslated.robots).toEqual({ index: true, follow: true });
      expect(untranslated.alternates?.canonical).toBe(`/en/process/${id}`);
      expect(untranslated.alternates?.languages).toBeUndefined();
    }

    // D1: exact-version pages stay HTTP 200 & indexable (no noindex), consolidate canonical
    // directly to the unversioned URL, and omit hreflang on the non-canonical versioned URL.
    const zhVersioned = await processOverview({
      params: Promise.resolve({ locale: "zh-CN", ref: versionedRef }),
      searchParams: Promise.resolve({}),
    });
    const enVersioned = await processOverview({
      params: Promise.resolve({ locale: "en", ref: versionedRef }),
      searchParams: Promise.resolve({}),
    });
    const deVersioned = await processOverview({
      params: Promise.resolve({ locale: "de", ref: versionedRef }),
      searchParams: Promise.resolve({}),
    });

    expect(zhVersioned.robots).toEqual({ index: true, follow: true });
    expect(zhVersioned.alternates?.canonical).toBe(`/zh-CN/process/${id}`);
    expect(zhVersioned.alternates?.languages).toBeUndefined();

    expect(enVersioned.robots).toEqual({ index: true, follow: true });
    expect(enVersioned.alternates?.canonical).toBe(`/en/process/${id}`);
    expect(enVersioned.alternates?.languages).toBeUndefined();

    expect(deVersioned.robots).toEqual({ index: true, follow: true });
    expect(deVersioned.alternates?.canonical).toBe(`/en/process/${id}`);
    expect(deVersioned.alternates?.languages).toBeUndefined();

    expect(datasetOverviewLocaleSeo(record, "zh-CN").emitJsonLd).toBe(true);
    expect(datasetOverviewLocaleSeo(record, "en").emitJsonLd).toBe(true);
    expect(datasetOverviewLocaleSeo(record, "en", { isVersionedRoute: true }).emitJsonLd).toBe(
      true,
    );
    expect(datasetOverviewLocaleSeo(record, "de").emitJsonLd).toBe(false);
    expect(datasetOverviewLocaleSeo(record, "fr").emitJsonLd).toBe(false);
    expect(datasetOverviewLocaleSeo(record, "de", { isVersionedRoute: true }).emitJsonLd).toBe(
      false,
    );
  });

  it("applies C1 interim on zh-CN-only datasets for both unversioned and versioned routes: never canonicalizes en/de/fr to zh-CN", async () => {
    const record = dataset("flow");
    record.metadata.names = [{ language: "zh-CN", value: "二氧化碳" }];
    record.metadata.generalComment = [];
    resolveDataset.mockResolvedValue(record);
    const id = record.key.id;
    const versionedRef = `${record.key.id}@${record.key.version}`;

    const zhPage = await flowOverview({
      params: Promise.resolve({ locale: "zh-CN", ref: id }),
      searchParams: Promise.resolve({}),
    });
    expect(zhPage.robots).toEqual({ index: true, follow: true });
    expect(zhPage.alternates?.canonical).toBe(`/zh-CN/flow/${id}`);
    expect(zhPage.alternates?.languages).toEqual({
      "zh-CN": `/zh-CN/flow/${id}`,
      "x-default": `/zh-CN/flow/${id}`,
    });
    expect(datasetOverviewLocaleSeo(record, "zh-CN").emitJsonLd).toBe(true);

    const zhVersioned = await flowOverview({
      params: Promise.resolve({ locale: "zh-CN", ref: versionedRef }),
      searchParams: Promise.resolve({}),
    });
    expect(zhVersioned.robots).toEqual({ index: true, follow: true });
    expect(zhVersioned.alternates?.canonical).toBe(`/zh-CN/flow/${id}`);
    expect(zhVersioned.alternates?.languages).toBeUndefined();

    for (const locale of ["en", "de", "fr"] as const) {
      for (const ref of [id, versionedRef]) {
        const page = await flowOverview({
          params: Promise.resolve({ locale, ref }),
          searchParams: Promise.resolve({}),
        });
        expect(page.robots).toEqual({ index: false, follow: true });
        expect(page.alternates?.canonical).toBe(`/${locale}/flow/${id}`);
        expect(page.alternates?.languages).toBeUndefined();
      }
      expect(datasetOverviewLocaleSeo(record, locale).emitJsonLd).toBe(false);
    }
  });

  it("canonicalizes zh-CN/de/fr to unversioned /en on en-only datasets and restores all 4 locales when translated", async () => {
    const enOnly = dataset("process");
    resolveDataset.mockResolvedValue(enOnly);
    const id = enOnly.key.id;

    const enPage = await processOverview({
      params: Promise.resolve({ locale: "en", ref: id }),
      searchParams: Promise.resolve({}),
    });
    expect(enPage.alternates?.canonical).toBe(`/en/process/${id}`);
    expect(enPage.alternates?.languages).toEqual({
      en: `/en/process/${id}`,
      "x-default": `/en/process/${id}`,
    });

    for (const locale of ["zh-CN", "de", "fr"] as const) {
      const page = await processOverview({
        params: Promise.resolve({ locale, ref: id }),
        searchParams: Promise.resolve({}),
      });
      expect(page.robots).toEqual({ index: true, follow: true });
      expect(page.alternates?.canonical).toBe(`/en/process/${id}`);
      expect(page.alternates?.languages).toBeUndefined();
    }

    const fourLocale = dataset("process");
    fourLocale.metadata.names = locales.map((language) => ({
      language,
      value: `Process ${language}`,
    }));
    resolveDataset.mockResolvedValue(fourLocale);
    for (const locale of locales) {
      const page = await processOverview({
        params: Promise.resolve({ locale, ref: id }),
        searchParams: Promise.resolve({}),
      });
      expect(page.robots).toEqual({ index: true, follow: true });
      expect(page.alternates?.canonical).toBe(`/${locale}/process/${id}`);
      expect(page.alternates?.languages).toEqual({
        "zh-CN": `/zh-CN/process/${id}`,
        en: `/en/process/${id}`,
        de: `/de/process/${id}`,
        fr: `/fr/process/${id}`,
        "x-default": `/en/process/${id}`,
      });
    }
  });

  it("marks datasets with no supported native locale noindex,follow while respecting the global gate", async () => {
    const record = dataset("process");
    record.metadata.names = [{ language: "und", value: "Neutral" }];
    record.metadata.generalComment = [];
    resolveDataset.mockResolvedValue(record);
    const id = record.key.id;

    for (const locale of locales) {
      const page = await processOverview({
        params: Promise.resolve({ locale, ref: id }),
        searchParams: Promise.resolve({}),
      });
      expect(page.robots).toEqual({ index: false, follow: true });
      expect(page.alternates?.canonical).toBe(`/${locale}/process/${id}`);
      expect(page.alternates?.languages).toBeUndefined();
    }

    vi.stubEnv("PORTAL_PUBLIC_INDEXING", "disabled");
    const translated = dataset("process");
    resolveDataset.mockResolvedValue(translated);
    const gated = await processOverview({
      params: Promise.resolve({ locale: "en", ref: id }),
      searchParams: Promise.resolve({}),
    });
    expect(gated.robots).toEqual({ index: false, follow: true });
  });
});

describe("real-field overview title and description templates", () => {
  it("builds factual, intent-bearing Process titles and descriptions across all 4 locales", () => {
    const record = dataset("process");
    record.metadata.names = [
      { language: "zh-CN", value: "中压电力" },
      { language: "en", value: "Electricity, medium voltage" },
      { language: "de", value: "Strom, Mittelspannung" },
      { language: "fr", value: "Électricité, moyenne tension" },
    ];
    record.metadata.generalComment = [];

    expect(datasetOverviewTitle(record, "en")).toBe(
      "Electricity, medium voltage (China, 2024) — LCA Process Dataset",
    );
    expect(datasetOverviewTitle(record, "zh-CN")).toBe("中压电力（中国，2024） — LCA 过程数据集");
    expect(datasetOverviewTitle(record, "de")).toBe(
      "Strom, Mittelspannung (China, 2024) – Ökobilanz-Prozessdatensatz",
    );
    expect(datasetOverviewTitle(record, "fr")).toBe(
      "Électricité, moyenne tension (Chine, 2024) — Jeu de données de processus ACV",
    );

    for (const locale of locales) {
      const description = datasetOverviewDescription(record, locale);
      expect(description).toContain("CN");
      expect(description).toContain("2024");
      expect(description).toContain("1 kWh");
      expect(description).toContain("01.00.000");
      expect(description).not.toContain(record.key.id);
      expect(Array.from(description).length).toBeLessThanOrEqual(maximumMetaDescriptionLength);
    }
  });

  it("builds factual Flow titles and descriptions without UUID fallback when generalComment is absent", () => {
    const record = dataset("flow");
    record.metadata.names = [
      { language: "zh-CN", value: "二氧化碳" },
      { language: "en", value: "Carbon dioxide" },
      { language: "de", value: "Kohlendioxid" },
      { language: "fr", value: "Dioxyde de carbone" },
    ];

    expect(datasetOverviewTitle(record, "en")).toBe(
      "Carbon dioxide (CAS 124-38-9, Elementary flow) — LCA Flow Dataset",
    );
    expect(datasetOverviewTitle(record, "zh-CN")).toBe(
      "二氧化碳（CAS 124-38-9，基本流） — LCA 流数据集",
    );
    expect(datasetOverviewTitle(record, "de")).toBe(
      "Kohlendioxid (CAS 124-38-9, Elementarfluss) – Ökobilanz-Flussdatensatz",
    );
    expect(datasetOverviewTitle(record, "fr")).toBe(
      "Dioxyde de carbone (CAS 124-38-9, Flux élémentaire) — Jeu de données de flux ACV",
    );

    for (const locale of locales) {
      const description = datasetOverviewDescription(record, locale);
      expect(description).toContain("CAS 124-38-9");
      expect(description).toContain("01.00.000");
      expect(description).not.toContain(record.key.id);
      expect(Array.from(description).length).toBeLessThanOrEqual(maximumMetaDescriptionLength);
    }
  });

  it("omits absent structured fields, handles missing names cleanly, and clamps without mid-word breaks", () => {
    const sparse = dataset("process");
    if (sparse.metadata.kind !== "process") throw new Error("expected process");
    sparse.metadata.names = [];
    sparse.metadata.generalComment = [];
    sparse.metadata.geography = { code: null, label: [], precision: "unknown" };
    sparse.metadata.referenceYear = null;
    sparse.metadata.functionalUnit = { amount: null, unit: null, description: [] };

    expect(datasetOverviewTitle(sparse, "en")).toBe("LCA Process Dataset (v01.00.000)");
    expect(datasetOverviewDescription(sparse, "en")).toBe(
      "LCA process dataset · Version: 01.00.000",
    );
    expect(datasetOverviewTitle(sparse, "en")).not.toContain(sparse.key.id);
    expect(datasetOverviewDescription(sparse, "en")).not.toContain(sparse.key.id);

    const longText =
      "Electricity generation from supercritical pulverized coal combustion plant with flue gas desulfurization and selective catalytic reduction in industrial grids";
    const clamped = clampMetadataText(longText, 80);
    expect(Array.from(clamped).length).toBeLessThanOrEqual(80);
    expect(longText.startsWith(clamped)).toBe(true);
    // The next character in the source must be whitespace (proving no mid-word split).
    expect(longText[clamped.length]).toBe(" ");

    const astral = "🌍".repeat(170);
    const clampedAstral = clampMetadataText(astral, 160);
    expect(Array.from(clampedAstral)).toHaveLength(160);
    expect(
      /(?:[\uD800-\uDBFF](?![\uDC00-\uDFFF]))|(?:(?<![\uD800-\uDBFF])[\uDC00-\uDFFF])/u.test(
        clampedAstral,
      ),
    ).toBe(false);
  });
});
