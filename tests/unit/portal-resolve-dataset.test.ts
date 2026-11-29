import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  publicDatasetEnvelopeSchema,
  publicVersionPageSchema,
  type PublicDatasetEnvelope,
  type PublicVersionPage,
} from "@/server/contracts/portal";
import fixture from "../fixtures/portal/catalog-v1.json";

const notFoundMock = vi.hoisted(() =>
  vi.fn<() => never>(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
);
const redirectMock = vi.hoisted(() =>
  vi.fn<(target: string) => never>((target: string) => {
    throw new Error(`NEXT_REDIRECT:${target}`);
  }),
);
const getPublicDatasetMock = vi.hoisted(() =>
  vi.fn<
    (input: {
      kind: "process" | "flow";
      id: string;
      version: string;
    }) => Promise<PublicDatasetEnvelope | null>
  >(),
);
const listPublicDatasetVersionsMock = vi.hoisted(() =>
  vi.fn<
    (input: { kind: "process" | "flow"; id: string; limit: number }) => Promise<PublicVersionPage>
  >(),
);

vi.mock("next/navigation", () => ({
  notFound: notFoundMock,
  redirect: redirectMock,
}));
vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    cache: <Args extends unknown[], Result>(fn: (...args: Args) => Result) => fn,
  };
});
vi.mock("@/server/data/catalog", () => ({
  getPublicDataset: getPublicDatasetMock,
  listPublicDatasetVersions: listPublicDatasetVersionsMock,
}));

import { resolvePublicDataset } from "@/features/catalog/resolve-public-dataset";

const processDataset = publicDatasetEnvelopeSchema.parse(fixture.datasetProcess);
const flowDataset = publicDatasetEnvelopeSchema.parse(fixture.datasetFlow);
const processVersions = publicVersionPageSchema.parse(fixture.versions);

describe("resolvePublicDataset (D1 unversioned HTTP 200 + exact-version preservation)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads the latest public version directly for unversioned UUID routes without redirecting", async () => {
    listPublicDatasetVersionsMock.mockResolvedValue(processVersions);
    getPublicDatasetMock.mockResolvedValue(processDataset);

    const resolved = await resolvePublicDataset("process", "en", processDataset.key.id);

    expect(resolved).toEqual(processDataset);
    expect(redirectMock).not.toHaveBeenCalled();
    expect(listPublicDatasetVersionsMock).toHaveBeenCalledWith({
      kind: "process",
      id: processDataset.key.id,
      limit: 50,
    });
    expect(getPublicDatasetMock).toHaveBeenCalledWith(processDataset.key);
  });

  it("loads exact pinned versions directly without listing versions", async () => {
    getPublicDatasetMock.mockResolvedValue(flowDataset);

    const resolved = await resolvePublicDataset(
      "flow",
      "zh-CN",
      `${flowDataset.key.id}%40${flowDataset.key.version}`,
    );

    expect(resolved).toEqual(flowDataset);
    expect(redirectMock).not.toHaveBeenCalled();
    expect(listPublicDatasetVersionsMock).not.toHaveBeenCalled();
    expect(getPublicDatasetMock).toHaveBeenCalledWith(flowDataset.key);
  });

  it("calls notFound when an unversioned UUID has no latest version or the latest record is unavailable", async () => {
    listPublicDatasetVersionsMock.mockResolvedValue({
      ...processVersions,
      items: [],
    });
    await expect(resolvePublicDataset("process", "en", processDataset.key.id)).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(getPublicDatasetMock).not.toHaveBeenCalled();

    listPublicDatasetVersionsMock.mockResolvedValue(processVersions);
    getPublicDatasetMock.mockResolvedValue(null);
    await expect(resolvePublicDataset("process", "en", processDataset.key.id)).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
  });

  it("calls notFound for malformed, undecodable, or missing exact references", async () => {
    expect(() => resolvePublicDataset("process", "en", "%E0%A4%A")).toThrow("NEXT_NOT_FOUND");
    await expect(resolvePublicDataset("process", "en", "not-a-valid-ref")).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );

    getPublicDatasetMock.mockResolvedValue(null);
    await expect(
      resolvePublicDataset("process", "en", `${processDataset.key.id}@01.00.000`),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
