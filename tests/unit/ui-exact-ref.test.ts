import { describe, expect, it } from "vitest";

import {
  encodeExactDatasetRefPath,
  isDatasetUuid,
  isExactDatasetRef,
  isUnversionedDatasetRouteRef,
  normalizedDatasetRouteRef,
  parseExactDatasetRef,
} from "@/features/catalog/exact-ref";

const historicalUuid = "00000000-0000-0000-0000-000000000000";

describe("Portal exact references", () => {
  it("matches the lowercase database UUID and strict version contract", () => {
    expect(isDatasetUuid(historicalUuid)).toBe(true);
    expect(isExactDatasetRef(`${historicalUuid}@01.00.000`)).toBe(true);
    expect(parseExactDatasetRef(`${historicalUuid}@01.00.000`)).toEqual({
      id: historicalUuid,
      version: "01.00.000",
    });
  });

  it("preserves literal @ while encoding path-unsafe characters in dataset refs", () => {
    const exactRef = `${historicalUuid}@01.00.000`;
    expect(encodeExactDatasetRefPath(exactRef)).toBe(exactRef);
    expect(encodeExactDatasetRefPath(exactRef)).not.toContain("%40");
    expect(encodeExactDatasetRefPath("a/b?c@01.00.000")).toBe("a%2Fb%3Fc@01.00.000");
  });

  it("distinguishes unversioned UUID route refs from exact-version refs and normalizes %40", () => {
    const key = { id: historicalUuid, version: "01.00.000" };
    expect(isUnversionedDatasetRouteRef(historicalUuid)).toBe(true);
    expect(isUnversionedDatasetRouteRef(`${historicalUuid}@01.00.000`)).toBe(false);
    expect(isUnversionedDatasetRouteRef(`${historicalUuid}%4001.00.000`)).toBe(false);
    expect(isUnversionedDatasetRouteRef("%E0%A4%A")).toBe(false);
    expect(normalizedDatasetRouteRef(key, historicalUuid)).toBe(historicalUuid);
    expect(normalizedDatasetRouteRef(key, `${historicalUuid}@01.00.000`)).toBe(
      `${historicalUuid}@01.00.000`,
    );
    expect(normalizedDatasetRouteRef(key, `${historicalUuid}%4001.00.000`)).toBe(
      `${historicalUuid}@01.00.000`,
    );
  });

  it("rejects versions or case that the server contract rejects", () => {
    expect(isExactDatasetRef(`${historicalUuid}@v1`)).toBe(false);
    expect(isExactDatasetRef("AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA@01.00.000")).toBe(false);
  });
});
