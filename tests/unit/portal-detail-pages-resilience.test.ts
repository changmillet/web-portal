import { createElement, type ComponentType, type ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { cleanup, render as renderBase, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import enMessages from "@/i18n/messages/en.json";
import {
  publicDatasetEnvelopeSchema,
  publicExchangePageSchema,
  type PublicDatasetEnvelope,
} from "@/server/contracts/portal";
import { PortalDataError } from "@/server/data/portal-data-error";
import { PortalLciaInputError, type PublishedLciaResult } from "@/server/lcia/client";
import type { ComparablePublishedLciaResult } from "@/server/lcia/compare";
import fixture from "../fixtures/portal/catalog-v1.json";

type Translator = (key: string, values?: Record<string, string | number>) => string;

const mocks = vi.hoisted(() => ({
  resolvePublicDataset: vi.fn<(kind: "process" | "flow") => Promise<PublicDatasetEnvelope>>(),
  getPublicDataset: vi.fn<() => Promise<PublicDatasetEnvelope | null>>(),
  listPublicProcessExchanges: vi.fn<() => Promise<unknown>>(),
  getPublicFlowLinkEligibility: vi.fn<() => Promise<ReadonlySet<string>>>(),
  listPublicDatasetVersions: vi.fn<() => Promise<unknown>>(),
  queryPublishedLcia: vi.fn<() => Promise<PublishedLciaResult>>(),
  getComparablePublishedLciaValues: vi.fn<() => Promise<ComparablePublishedLciaResult>>(),
}));

vi.mock("@/features/catalog/resolve-public-dataset", () => ({
  resolvePublicDataset: mocks.resolvePublicDataset,
}));
vi.mock("@/server/data/catalog", () => ({
  getPublicDataset: mocks.getPublicDataset,
  listPublicProcessExchanges: mocks.listPublicProcessExchanges,
  getPublicFlowLinkEligibility: mocks.getPublicFlowLinkEligibility,
  listPublicDatasetVersions: mocks.listPublicDatasetVersions,
}));
vi.mock("@/server/lcia/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/lcia/client")>();
  return {
    ...actual,
    queryPublishedLcia: mocks.queryPublishedLcia,
  };
});
vi.mock("@/server/lcia/compare", () => ({
  getComparablePublishedLciaValues: mocks.getComparablePublishedLciaValues,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async ({ namespace }: { namespace: string }): Promise<Translator> => {
    return (key: string, values?: Record<string, string | number>) => {
      const value = (enMessages as Record<string, Record<string, unknown>>)[namespace]?.[key];
      const template = typeof value === "string" ? value : key;
      if (!values) return template;
      return template.replace(/\{(\w+)\}/gu, (_match, name: string) =>
        String(values[name] ?? `{${name}}`),
      );
    };
  },
  setRequestLocale: vi.fn<(locale: string) => void>(),
}));
vi.mock("next/navigation", () => ({
  notFound: vi.fn<() => never>(),
  useRouter: () => ({ push: vi.fn<() => void>() }),
}));

import ComparePage from "@/app/[locale]/compare/page";
import FlowVersionsPage from "@/app/[locale]/flow/[ref]/versions/page";
import ProcessExchangesPage from "@/app/[locale]/process/[ref]/exchanges/page";
import ProcessLciaPage from "@/app/[locale]/process/[ref]/lcia/page";
import ProcessVersionsPage from "@/app/[locale]/process/[ref]/versions/page";

const IntlProvider = NextIntlClientProvider as unknown as ComponentType<{
  locale: string;
  messages: typeof enMessages;
  children?: ReactNode;
}>;

function render(node: ReactNode) {
  return renderBase(createElement(IntlProvider, { locale: "en", messages: enMessages }, node));
}

const processDataset = publicDatasetEnvelopeSchema.parse(fixture.datasetProcess);
const secondProcessDataset = publicDatasetEnvelopeSchema.parse({
  ...fixture.datasetProcess,
  key: {
    ...fixture.datasetProcess.key,
    id: "77777777-7777-7777-7777-777777777777",
  },
});
const flowDataset = publicDatasetEnvelopeSchema.parse(fixture.datasetFlow);
const exchangePage = publicExchangePageSchema.parse(fixture.exchanges);

const processRef = `${processDataset.key.id}@${processDataset.key.version}`;
const secondProcessRef = `${secondProcessDataset.key.id}@${secondProcessDataset.key.version}`;
const flowRef = `${flowDataset.key.id}@${flowDataset.key.version}`;

describe("detail and compare SSR page failure resilience", () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolvePublicDataset.mockImplementation(async (kind) =>
      kind === "process" ? processDataset : flowDataset,
    );
  });

  it("degrades ProcessLciaPage to temporarily unavailable alert on invalid cursor", async () => {
    mocks.queryPublishedLcia.mockRejectedValue(new PortalLciaInputError());

    const element = await ProcessLciaPage({
      params: Promise.resolve({ locale: "en", ref: processRef }),
      searchParams: Promise.resolve({ cursor: "badcursor" }),
    });
    render(element);

    expect(screen.getByText(enMessages.Detail.lciaFailureTitle)).toBeInTheDocument();
    expect(screen.getByText(enMessages.Detail.lciaGuardUnavailable)).toBeInTheDocument();
  });

  it("keeps ComparePage metadata workbench intact when LCIA discovery or comparable lookup rejects input", async () => {
    mocks.getPublicDataset
      .mockResolvedValueOnce(processDataset)
      .mockResolvedValueOnce(secondProcessDataset);
    mocks.queryPublishedLcia.mockRejectedValue(new PortalLciaInputError());
    mocks.getComparablePublishedLciaValues.mockRejectedValue(new PortalLciaInputError());

    const element = await ComparePage({
      params: Promise.resolve({ locale: "en" }),
      searchParams: Promise.resolve({
        ids: `${processRef},${secondProcessRef}`,
        impactCategoryId: "climate-change",
      }),
    });
    render(element);

    expect(screen.getByText(enMessages.Compare.noImpactOptions)).toBeInTheDocument();
    expect(screen.getByText(enMessages.Compare.matrix)).toBeInTheDocument();
  });

  it("degrades ProcessExchangesPage on bad cursor without crashing", async () => {
    mocks.listPublicProcessExchanges.mockRejectedValue(new PortalDataError("invalid_request"));

    const element = await ProcessExchangesPage({
      params: Promise.resolve({ locale: "en", ref: processRef }),
      searchParams: Promise.resolve({ cursor: "badcursor" }),
    });
    render(element);

    expect(screen.getByText(enMessages.Common.errorTitle)).toBeInTheDocument();
    expect(screen.getByText(enMessages.Common.errorDescription)).toBeInTheDocument();
    expect(screen.queryByText(enMessages.Detail.exchangesEmpty)).not.toBeInTheDocument();
  });

  it("renders exchange rows without links when flow link eligibility transiently fails", async () => {
    mocks.listPublicProcessExchanges.mockResolvedValue(exchangePage);
    mocks.getPublicFlowLinkEligibility.mockRejectedValue(
      new PortalDataError("upstream_unavailable"),
    );

    const element = await ProcessExchangesPage({
      params: Promise.resolve({ locale: "en", ref: processRef }),
      searchParams: Promise.resolve({}),
    });
    render(element);

    expect(screen.getAllByText("Carbon dioxide").length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Carbon dioxide" })).not.toBeInTheDocument();
  });

  it("degrades ProcessVersionsPage and FlowVersionsPage on bad cursor or upstream failure", async () => {
    mocks.listPublicDatasetVersions.mockRejectedValue(new PortalDataError("invalid_request"));

    const processElement = await ProcessVersionsPage({
      params: Promise.resolve({ locale: "en", ref: processRef }),
      searchParams: Promise.resolve({ cursor: "badcursor" }),
    });
    render(processElement);
    expect(screen.getByText(enMessages.Common.errorTitle)).toBeInTheDocument();
    expect(screen.queryByText(enMessages.Detail.versionsEmpty)).not.toBeInTheDocument();

    cleanup();

    mocks.listPublicDatasetVersions.mockRejectedValue(new PortalDataError("upstream_unavailable"));
    const flowElement = await FlowVersionsPage({
      params: Promise.resolve({ locale: "en", ref: flowRef }),
      searchParams: Promise.resolve({ cursor: "badcursor" }),
    });
    render(flowElement);
    expect(screen.getByText(enMessages.Common.errorTitle)).toBeInTheDocument();
    expect(screen.queryByText(enMessages.Detail.versionsEmpty)).not.toBeInTheDocument();
  });

  it("degrades ProcessLciaPage when LCIA reports temporarily_unavailable (e.g., missing HMAC config) and rethrows unexpected errors", async () => {
    mocks.queryPublishedLcia.mockResolvedValue({ status: "temporarily_unavailable", data: null });

    const element = await ProcessLciaPage({
      params: Promise.resolve({ locale: "en", ref: processRef }),
      searchParams: Promise.resolve({}),
    });
    render(element);

    expect(screen.getByText(enMessages.Detail.lciaFailureTitle)).toBeInTheDocument();
    expect(screen.getByText(enMessages.Detail.lciaGuardUnavailable)).toBeInTheDocument();

    cleanup();

    mocks.queryPublishedLcia.mockRejectedValue(new Error("unexpected lcia failure"));
    await expect(
      ProcessLciaPage({
        params: Promise.resolve({ locale: "en", ref: processRef }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("unexpected lcia failure");
  });

  it("keeps ComparePage workbench intact on missing HMAC config or single-candidate PortalDataError", async () => {
    mocks.getPublicDataset
      .mockResolvedValueOnce(processDataset)
      .mockRejectedValueOnce(new PortalDataError("upstream_unavailable"));
    mocks.queryPublishedLcia.mockResolvedValue({ status: "temporarily_unavailable", data: null });

    const element = await ComparePage({
      params: Promise.resolve({ locale: "en" }),
      searchParams: Promise.resolve({
        ids: `${processRef},${secondProcessRef}`,
        impactCategoryId: "climate-change",
      }),
    });
    render(element);

    expect(screen.getByText(enMessages.Compare.matrix)).toBeInTheDocument();
    expect(screen.getByText(enMessages.Compare.noImpactOptions)).toBeInTheDocument();
    expect(screen.getAllByText(secondProcessRef).length).toBeGreaterThan(0);
    expect(mocks.getComparablePublishedLciaValues).not.toHaveBeenCalled();
  });

  it("degrades ProcessExchangesPage on link-eligibility contract errors and upstream unavailability while rethrowing unexpected errors", async () => {
    mocks.listPublicProcessExchanges.mockResolvedValue(exchangePage);
    mocks.getPublicFlowLinkEligibility.mockRejectedValue(new PortalDataError("invalid_response"));

    const invalidEligibility = await ProcessExchangesPage({
      params: Promise.resolve({ locale: "en", ref: processRef }),
      searchParams: Promise.resolve({}),
    });
    render(invalidEligibility);
    expect(screen.getAllByText("Carbon dioxide").length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Carbon dioxide" })).not.toBeInTheDocument();

    cleanup();

    mocks.listPublicProcessExchanges.mockRejectedValue(new PortalDataError("upstream_unavailable"));
    const unavailableExchanges = await ProcessExchangesPage({
      params: Promise.resolve({ locale: "en", ref: processRef }),
      searchParams: Promise.resolve({}),
    });
    render(unavailableExchanges);
    expect(screen.getByText(enMessages.Common.errorTitle)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: enMessages.Common.next })).not.toBeInTheDocument();

    cleanup();

    mocks.listPublicProcessExchanges.mockResolvedValue(exchangePage);
    mocks.getPublicFlowLinkEligibility.mockRejectedValue(new Error("unexpected eligibility error"));
    await expect(
      ProcessExchangesPage({
        params: Promise.resolve({ locale: "en", ref: processRef }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("unexpected eligibility error");
  });
});
