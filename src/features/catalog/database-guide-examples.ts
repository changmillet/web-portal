import type { PortalLocale } from "@/i18n/routing";

export type RepresentativeDatasetSectorKey =
  "exampleSectorElectricity" | "exampleSectorTransport" | "exampleSectorSteel";

export type RepresentativeProcessExample = {
  readonly id: string;
  readonly version: string;
  readonly sectorKey: RepresentativeDatasetSectorKey;
  readonly title: {
    readonly en: string;
    readonly "zh-CN": string;
  };
  readonly geographyCode: string;
  readonly referenceYear: string;
  readonly functionalUnit: string;
  readonly source: {
    readonly en: string;
    readonly "zh-CN": string;
  };
};

/**
 * Representative public process records verified against live https://www.tiangong.earth/ pages.
 * Each entry illustrates one concrete public version and never represents whole-database coverage.
 */
export const tiangongRepresentativeProcessExamples: readonly RepresentativeProcessExample[] = [
  {
    id: "00b5929e-1906-4aed-b305-8909d55631ab",
    version: "01.01.004",
    sectorKey: "exampleSectorElectricity",
    title: {
      en: "Electricity, alternating current; grid-average electricity supply; consumption mix, to user; 35–330 kV",
      "zh-CN": "电力，交流电; 电网平均供电; 消费组合，到用户; 35–330千伏",
    },
    geographyCode: "CN-AH",
    referenceYear: "2022",
    functionalUnit: "3.6 MJ",
    source: {
      en: "Tiangong LCA Data Working Group",
      "zh-CN": "天工LCA数据团队",
    },
  },
  {
    id: "01a94b16-2fd8-5dbd-a6ba-5cd2e84eb279",
    version: "01.01.001",
    sectorKey: "exampleSectorTransport",
    title: {
      en: "Rigid Truck transport; MDV, Total weight 10.5-12.5 t, diesel driven, cargo; consumption mix, to consumer; 1 tkm MDV, Total weight 10.5-12.5 t, diesel driven, cargo",
      "zh-CN":
        "非铰接货车运输; MDV，总质量10.5-12.5吨，柴油驱动，货运; 消费混合，面向终端消费者; 1 吨公里MDV，总质量10.5-12.5吨，柴油驱动，货运",
    },
    geographyCode: "CN",
    referenceYear: "2024",
    functionalUnit: "1 t*km",
    source: {
      en: "Tiangong LCA Data Working Group",
      "zh-CN": "天工LCA数据团队",
    },
  },
  {
    id: "01aefc25-2cd3-4255-9300-e99827acd513",
    version: "01.01.001",
    sectorKey: "exampleSectorSteel",
    title: {
      en: "Alloy steel slab production (BF–BOF route); Integrated BF–BOF steelmaking + continuous casting; Production mix, at plant | GLO",
      "zh-CN": "合金钢板坯生产（BF–BOF路线）; 一体化 BF–BOF 炼钢 + 连铸; 生产混合，在工厂",
    },
    geographyCode: "GLO",
    referenceYear: "2026",
    functionalUnit: "1 kg",
    source: {
      en: "Tiangong LCA Data Working Group",
      "zh-CN": "天工LCA数据团队",
    },
  },
] as const;

/** Mirrors Portal's explicit source-language fallback marker (`[en]`) for de/fr records authored in en/zh. */
export function localizedExampleField(
  values: { readonly en: string; readonly "zh-CN": string },
  locale: PortalLocale,
): string {
  if (locale === "zh-CN") return values["zh-CN"];
  if (locale === "en") return values.en;
  return `${values.en} [en]`;
}
