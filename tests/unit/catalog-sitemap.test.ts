import { describe, expect, it, vi } from "vitest";

import {
  assertCatalogSitemapXmlWithinLimit,
  CatalogSitemapError,
  catalogSitemapFailureCacheControl,
  catalogSitemapPartsPerShard,
  catalogSitemapSharedCacheControl,
  catalogSitemapShardCount,
  createCatalogSitemapIndexResponse,
  createRootCatalogSitemapResponse,
  createCatalogSitemapShardResponse,
  maximumCatalogSitemapItems,
  maximumCatalogSitemapItemsPerPart,
  maximumCatalogSitemapXmlBytes,
  parseCatalogSitemapShardSegment,
  readCatalogSitemapCacheControl,
  readCatalogSitemapSiteOrigin,
  renderCatalogSitemapShard,
  type CatalogSitemapDependencies,
} from "@/lib/catalog-sitemap";
import {
  parseCatalogSitemapShardSearch,
  rootCatalogSitemapIndexPath,
  rootCatalogSitemapShardPath,
} from "@/lib/catalog-sitemap-path";

const manifest = {
  schemaVersion: "portal.public-sitemap-manifest.v1" as const,
  shards: Array.from({ length: catalogSitemapShardCount }, (_, index) => ({
    shardCursor: `cursor-${index}`,
    maxItems: 4096 as const,
  })),
};

const processItem = {
  key: {
    kind: "process" as const,
    id: "11111111-1111-1111-1111-111111111111",
    version: "01.00.000",
  },
  modifiedAt: "2026-08-27T00:00:00Z",
};
const flowItem = {
  key: {
    kind: "flow" as const,
    id: "22222222-2222-2222-2222-222222222222",
    version: "01.00.000",
  },
  modifiedAt: "2026-08-27T00:00:00Z",
};

function dependencies(
  overrides: Partial<CatalogSitemapDependencies> = {},
): CatalogSitemapDependencies {
  return {
    environment: {
      SITE_URL: "https://portal.example",
      PORTAL_SITEMAP_CACHE_MODE: "shared-300",
    },
    loadManifest: vi.fn<CatalogSitemapDependencies["loadManifest"]>(async () => manifest),
    loadShard: vi.fn<CatalogSitemapDependencies["loadShard"]>(async ({ shardCursor }) => ({
      schemaVersion: "portal.public-sitemap-shard.v1" as const,
      shardCursor,
      items: [flowItem, processItem],
    })),
    ...overrides,
  };
}

describe("catalog sitemap Route Handler domain", () => {
  it("renders four bounded public parts per database shard without exposing opaque cursors", async () => {
    const fixture = dependencies();
    const response = await createCatalogSitemapIndexResponse("process", fixture);
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/xml; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe(catalogSitemapSharedCacheControl);
    expect(body.match(/<sitemap>/gu)).toHaveLength(
      catalogSitemapShardCount * catalogSitemapPartsPerShard,
    );
    expect(body).toContain("https://portal.example/catalog-process-sitemap.xml?shard=0&amp;part=0");
    expect(body).toContain(
      "https://portal.example/catalog-process-sitemap.xml?shard=63&amp;part=3",
    );
    expect(body).not.toContain("cursor-");
    expect(fixture.loadManifest).toHaveBeenCalledTimes(1);
    expect(fixture.loadShard).not.toHaveBeenCalled();
  });

  it("passes the selected manifest cursor byte-for-byte, filters by kind, emits unversioned URLs, and defaults to zh-CN/en without availableLocales", async () => {
    const fixture = dependencies();
    const response = await createCatalogSitemapShardResponse("process", "7-0.xml", fixture);
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(catalogSitemapSharedCacheControl);
    expect(fixture.loadShard).toHaveBeenCalledWith({ shardCursor: "cursor-7" });
    expect(body.match(/<url>/gu)).toHaveLength(2);
    expect(body.match(/<loc>/gu)).toHaveLength(2);
    expect(body).toContain(`<loc>https://portal.example/zh-CN/process/${processItem.key.id}</loc>`);
    expect(body).toContain(`<loc>https://portal.example/en/process/${processItem.key.id}</loc>`);
    expect(body).not.toContain(`@${processItem.key.version}`);
    expect(body).not.toContain(`/de/process/`);
    expect(body).not.toContain(`/fr/process/`);
    expect(body).toContain(
      `hreflang="zh-CN" href="https://portal.example/zh-CN/process/${processItem.key.id}"`,
    );
    expect(body).toContain(
      `hreflang="en" href="https://portal.example/en/process/${processItem.key.id}"`,
    );
    expect(body).toContain(
      `hreflang="x-default" href="https://portal.example/en/process/${processItem.key.id}"`,
    );
    expect(body).not.toContain('hreflang="de"');
    expect(body).not.toContain('hreflang="fr"');
    expect(body).not.toContain(flowItem.key.id);
    expect(body).not.toContain("cursor-7");
  });

  it("emits exact availableLocales with reciprocal unversioned hreflang and auto-restores de/fr when present", () => {
    const fourLocaleXml = renderCatalogSitemapShard("process", "https://portal.example", [
      { ...processItem, availableLocales: ["fr", "zh-CN", "en", "de"] },
    ]);
    expect(fourLocaleXml.match(/<url>/gu)).toHaveLength(4);
    expect(fourLocaleXml).toContain(
      `hreflang="zh-CN" href="https://portal.example/zh-CN/process/${processItem.key.id}"`,
    );
    expect(fourLocaleXml).toContain(
      `hreflang="en" href="https://portal.example/en/process/${processItem.key.id}"`,
    );
    expect(fourLocaleXml).toContain(
      `hreflang="de" href="https://portal.example/de/process/${processItem.key.id}"`,
    );
    expect(fourLocaleXml).toContain(
      `hreflang="fr" href="https://portal.example/fr/process/${processItem.key.id}"`,
    );
    expect(fourLocaleXml).toContain(
      `hreflang="x-default" href="https://portal.example/en/process/${processItem.key.id}"`,
    );
    expect(fourLocaleXml).not.toContain(`@${processItem.key.version}`);

    const chineseOnlyXml = renderCatalogSitemapShard("process", "https://portal.example", [
      { ...processItem, availableLocales: ["zh-CN"] },
    ]);
    expect(chineseOnlyXml.match(/<url>/gu)).toHaveLength(1);
    expect(chineseOnlyXml).toContain(
      `<loc>https://portal.example/zh-CN/process/${processItem.key.id}</loc>`,
    );
    expect(chineseOnlyXml).toContain(
      `hreflang="x-default" href="https://portal.example/zh-CN/process/${processItem.key.id}"`,
    );
    expect(chineseOnlyXml).not.toContain('hreflang="en"');
    expect(chineseOnlyXml).not.toContain(`@${processItem.key.version}`);

    const emptyLocalesXml = renderCatalogSitemapShard("process", "https://portal.example", [
      { ...processItem, availableLocales: [] },
    ]);
    expect(emptyLocalesXml.match(/<url>/gu)).toBeNull();
  });

  it("rejects non-canonical local route values before any upstream call", async () => {
    const fixture = dependencies();
    const invalidSegments = [
      "-1-0.xml",
      "64-0.xml",
      "01-0.xml",
      "1-4.xml",
      "1.0.xml",
      "cursor-7",
      "7.xml",
    ];

    const invalidKind = await createCatalogSitemapIndexResponse("private", fixture);
    expect(invalidKind.status).toBe(404);
    expect(invalidKind.headers.get("cache-control")).toBe(catalogSitemapFailureCacheControl);
    expect(invalidKind.headers.get("x-robots-tag")).toBe("noindex, nofollow");

    for (const segment of invalidSegments) {
      expect(parseCatalogSitemapShardSegment(segment)).toBeNull();
      const response = await createCatalogSitemapShardResponse("process", segment, fixture);
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe(catalogSitemapFailureCacheControl);
    }

    expect(fixture.loadManifest).not.toHaveBeenCalled();
    expect(fixture.loadShard).not.toHaveBeenCalled();
  });

  it("returns a generic no-store 503 for missing configuration and upstream failures", async () => {
    const missingConfiguration = dependencies({ environment: {} });
    const missingResponse = await createCatalogSitemapIndexResponse(
      "process",
      missingConfiguration,
    );
    expect(missingResponse.status).toBe(503);
    expect(missingResponse.headers.get("cache-control")).toBe(catalogSitemapFailureCacheControl);
    expect(missingResponse.headers.get("retry-after")).toBe("60");
    expect(await missingResponse.text()).toBe("Sitemap temporarily unavailable\n");
    expect(missingConfiguration.loadManifest).not.toHaveBeenCalled();

    const upstreamFailure = dependencies({
      loadManifest: vi.fn<CatalogSitemapDependencies["loadManifest"]>(async () => {
        throw new Error("private upstream detail");
      }),
    });
    const upstreamResponse = await createCatalogSitemapIndexResponse("flow", upstreamFailure);
    expect(upstreamResponse.status).toBe(503);
    expect(await upstreamResponse.text()).not.toContain("private upstream detail");
  });

  it("fails closed when the shard cursor echo or latest-identity uniqueness drifts", async () => {
    const mismatch = dependencies({
      loadShard: vi.fn<CatalogSitemapDependencies["loadShard"]>(async () => ({
        schemaVersion: "portal.public-sitemap-shard.v1" as const,
        shardCursor: "different-cursor",
        items: [processItem],
      })),
    });
    expect((await createCatalogSitemapShardResponse("process", "0-0.xml", mismatch)).status).toBe(
      503,
    );

    expect(() =>
      renderCatalogSitemapShard("process", "https://portal.example", [
        processItem,
        { ...processItem, key: { ...processItem.key, version: "02.00.000" } },
      ]),
    ).toThrow(CatalogSitemapError);
  });

  it("enforces the partitioned item and strict sub-5-MiB UTF-8 XML limits", () => {
    const boundaryItems = Array.from({ length: maximumCatalogSitemapItemsPerPart }, (_, index) => ({
      key: {
        kind: "process" as const,
        id: `00000000-0000-0000-0000-${index.toString(16).padStart(12, "0")}`,
        version: "01.00.000",
      },
      modifiedAt: "2026-08-27T00:00:00Z",
      availableLocales: ["zh-CN", "en", "de", "fr"] as const,
    }));
    const boundaryXml = renderCatalogSitemapShard(
      "process",
      "https://portal.example",
      boundaryItems,
    );
    expect(boundaryXml.match(/<url>/gu)).toHaveLength(maximumCatalogSitemapItemsPerPart * 4);
    expect(new TextEncoder().encode(boundaryXml).byteLength).toBeLessThan(
      maximumCatalogSitemapXmlBytes,
    );
    expect(() =>
      renderCatalogSitemapShard("process", "https://portal.example", [
        ...boundaryItems,
        { ...processItem, key: { ...processItem.key, id: "ffffffff-ffff-ffff-ffff-ffffffffffff" } },
      ]),
    ).toThrow(CatalogSitemapError);
    expect(maximumCatalogSitemapItemsPerPart * catalogSitemapPartsPerShard).toBe(
      maximumCatalogSitemapItems,
    );
    expect(
      assertCatalogSitemapXmlWithinLimit("x".repeat(maximumCatalogSitemapXmlBytes - 1)),
    ).toHaveLength(maximumCatalogSitemapXmlBytes - 1);
    expect(() =>
      assertCatalogSitemapXmlWithinLimit("x".repeat(maximumCatalogSitemapXmlBytes)),
    ).toThrow(CatalogSitemapError);
  });

  it("accepts only an HTTPS or loopback origin-only SITE_URL", () => {
    expect(readCatalogSitemapSiteOrigin({ SITE_URL: "https://portal.example" })).toBe(
      "https://portal.example",
    );
    expect(readCatalogSitemapSiteOrigin({ SITE_URL: "http://localhost:3000" })).toBe(
      "http://localhost:3000",
    );
    for (const invalid of [
      undefined,
      "http://portal.example",
      "https://user:secret@portal.example",
      "https://portal.example/path",
      "https://portal.example?query=1",
    ]) {
      expect(() => readCatalogSitemapSiteOrigin({ SITE_URL: invalid })).toThrow(
        CatalogSitemapError,
      );
    }
  });

  it("defaults to no-store and enables shared caching only on a proven non-Vercel target", async () => {
    expect(readCatalogSitemapCacheControl({})).toBe("no-store");
    expect(readCatalogSitemapCacheControl({ PORTAL_SITEMAP_CACHE_MODE: "shared-300" })).toBe(
      catalogSitemapSharedCacheControl,
    );
    expect(() =>
      readCatalogSitemapCacheControl({
        PORTAL_SITEMAP_CACHE_MODE: "shared-300",
        VERCEL: "1",
      }),
    ).toThrow(CatalogSitemapError);
    expect(() =>
      readCatalogSitemapCacheControl({ PORTAL_SITEMAP_CACHE_MODE: "unbounded" }),
    ).toThrow(CatalogSitemapError);

    const noStoreFixture = dependencies({
      environment: { SITE_URL: "https://portal.example" },
    });
    const response = await createCatalogSitemapIndexResponse("process", noStoreFixture);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("maps only canonical root-level index and shard paths", () => {
    expect(rootCatalogSitemapIndexPath("process")).toBe("/catalog-process-sitemap.xml");
    expect(rootCatalogSitemapShardPath("flow", 63, 3)).toBe(
      "/catalog-flow-sitemap.xml?shard=63&part=3",
    );
    expect(parseCatalogSitemapShardSearch("?shard=0&part=0")).toEqual({
      partIndex: 0,
      shardIndex: 0,
    });
    expect(parseCatalogSitemapShardSearch("?shard=63&part=3")).toEqual({
      partIndex: 3,
      shardIndex: 63,
    });
    for (const invalid of [
      "?shard=01&part=0",
      "?shard=64&part=0",
      "?shard=1.0&part=0",
      "?shard=0&part=4",
      "?part=0&shard=0",
      "?shard=0&part=0&bust=1",
    ]) {
      expect(parseCatalogSitemapShardSearch(invalid)).toBeNull();
    }
  });

  it("rejects root route query variants before upstream work", async () => {
    const fixture = dependencies();
    const invalid = await createRootCatalogSitemapResponse(
      "process",
      new Request("https://portal.example/catalog-process-sitemap.xml?shard=01&part=0"),
      fixture,
    );
    expect(invalid.status).toBe(404);
    expect(invalid.headers.get("cache-control")).toBe("no-store");
    expect(fixture.loadManifest).not.toHaveBeenCalled();
    expect(fixture.loadShard).not.toHaveBeenCalled();
  });

  it("coalesces concurrent process and flow shard requests through the shared read coordinator", async () => {
    vi.stubEnv("PORTAL_DATA_BRANDS", "tiangong_lca");
    vi.stubEnv("SUPABASE_URL", `https://portal-${crypto.randomUUID()}.supabase.co`);
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_abcdefghijklmnopqrstuvwxyz");
    vi.stubEnv("SITE_URL", "https://portal.example");

    let manifestCalls = 0;
    let shardCalls = 0;
    let releaseShard!: () => void;
    const shardGate = new Promise<void>((resolve) => {
      releaseShard = resolve;
    });
    vi.spyOn(globalThis, "fetch").mockImplementation(async (target) => {
      const url = target instanceof URL ? target.pathname : new Request(target).url;
      if (url.endsWith("/portal_sitemap_manifest_v2")) {
        manifestCalls += 1;
        await Promise.resolve();
        return Response.json(manifest);
      }
      if (url.endsWith("/portal_sitemap_shard_v2")) {
        shardCalls += 1;
        await shardGate;
        return Response.json({
          schemaVersion: "portal.public-sitemap-shard.v1",
          shardCursor: "cursor-7",
          items: [flowItem, processItem],
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    try {
      const requests = (["process", "flow"] as const).flatMap((kind) =>
        [0, 1, 2, 3].map((part) =>
          createRootCatalogSitemapResponse(
            kind,
            new Request(`https://portal.example/catalog-${kind}-sitemap.xml?shard=7&part=${part}`),
          ),
        ),
      );
      await new Promise((resolve) => setTimeout(resolve, 10));
      releaseShard();
      const responses = await Promise.all(requests);

      expect(responses.every((response) => response.status === 200)).toBe(true);
      expect(manifestCalls).toBe(1);
      expect(shardCalls).toBe(1);
    } finally {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
    }
  });
});
