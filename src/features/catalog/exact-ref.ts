const datasetUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const exactRefPattern = new RegExp(
  `^${datasetUuidPattern.source.slice(1, -1)}@\\d{2}\\.\\d{2}\\.\\d{3}$`,
);

export function isDatasetUuid(value: string): boolean {
  return datasetUuidPattern.test(value);
}

export function isExactDatasetRef(value: string): boolean {
  return value.length === 46 && exactRefPattern.test(value);
}

export function parseExactDatasetRef(value: string): { id: string; version: string } | null {
  if (!isExactDatasetRef(value)) return null;
  const separator = value.lastIndexOf("@");

  return {
    id: value.slice(0, separator),
    version: value.slice(separator + 1),
  };
}

/**
 * Encode an exact dataset reference for URL path segments while keeping the literal `@` separator
 * intact so internal links match canonical and sitemap URLs without `%40` encoding drift.
 */
export function encodeExactDatasetRefPath(value: string): string {
  return value.split("@").map(encodeURIComponent).join("@");
}
