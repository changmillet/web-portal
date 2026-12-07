import "server-only";

export class PortalBodyTooLargeError extends Error {
  constructor() {
    super("Request body exceeds the maximum allowed byte size.");
    this.name = "PortalBodyTooLargeError";
  }
}

export type BffRequestFailure =
  | { ok: false; status: 403; code: "cross_origin_request"; errorCode: "cross_origin_request" }
  | { ok: false; status: 415; code: "invalid_request"; errorCode: "unsupported_media_type" }
  | { ok: false; status: 413; code: "body_too_large"; errorCode: "body_too_large" }
  | { ok: false; status: 400; code: "invalid_request"; errorCode: "invalid_request" };

export type BffJsonBodyResult = { ok: true; rawBody: Uint8Array<ArrayBuffer> } | BffRequestFailure;

export function expectedSameOrigin(request: Request): string | null {
  try {
    const url = new URL(process.env.SITE_URL || request.url);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return !url.username &&
      !url.password &&
      (url.protocol === "https:" || (url.protocol === "http:" && loopback))
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

export function isSameOriginRequest(
  request: Request,
  options: { checkHost?: boolean } = {},
): boolean {
  const fetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase() ?? null;
  if (fetchSite !== null && fetchSite !== "same-origin" && fetchSite !== "none") {
    return false;
  }

  const origin = request.headers.get("origin");
  if (origin !== null) {
    const allowed = expectedSameOrigin(request);
    try {
      if (!allowed || new URL(origin).origin !== allowed) {
        return false;
      }
    } catch {
      return false;
    }
  }

  if (options.checkHost) {
    const allowed = expectedSameOrigin(request);
    if (!allowed) return false;
    const host = request.headers.get("host");
    if (host !== null && host.trim().toLowerCase() !== new URL(allowed).host.toLowerCase()) {
      return false;
    }
  }

  return true;
}

export function isJsonContentType(request: Request): boolean {
  return (
    request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() ===
    "application/json"
  );
}

export async function readBoundedStreamBytes(
  body: ReadableStream<Uint8Array> | null,
  maximumBytes: number,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!body) {
    return new Uint8Array();
  }

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maximumBytes) {
        try {
          await reader.cancel();
        } catch {
          // The bounded read has already failed closed.
        }
        throw new PortalBodyTooLargeError();
      }
      const stableChunk = new Uint8Array(value.byteLength);
      stableChunk.set(value);
      chunks.push(stableChunk);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readSameOriginJsonBody(
  request: Request,
  options: {
    maximumBytes: number;
    allowEmpty?: boolean;
    checkHost?: boolean;
  },
): Promise<BffJsonBodyResult> {
  if (!isSameOriginRequest(request, { checkHost: options.checkHost })) {
    return {
      ok: false,
      status: 403,
      code: "cross_origin_request",
      errorCode: "cross_origin_request",
    };
  }

  if (!isJsonContentType(request)) {
    return {
      ok: false,
      status: 415,
      code: "invalid_request",
      errorCode: "unsupported_media_type",
    };
  }

  const declaredLength = request.headers.get("content-length");
  if (
    declaredLength !== null &&
    /^\d+$/u.test(declaredLength) &&
    Number(declaredLength) > options.maximumBytes
  ) {
    return {
      ok: false,
      status: 413,
      code: "body_too_large",
      errorCode: "body_too_large",
    };
  }

  let rawBody: Uint8Array<ArrayBuffer>;
  try {
    rawBody = await readBoundedStreamBytes(request.body, options.maximumBytes);
  } catch (error) {
    if (error instanceof PortalBodyTooLargeError) {
      return {
        ok: false,
        status: 413,
        code: "body_too_large",
        errorCode: "body_too_large",
      };
    }
    return {
      ok: false,
      status: 400,
      code: "invalid_request",
      errorCode: "invalid_request",
    };
  }

  if (!options.allowEmpty && rawBody.byteLength === 0) {
    return {
      ok: false,
      status: 400,
      code: "invalid_request",
      errorCode: "invalid_request",
    };
  }

  return { ok: true, rawBody };
}
