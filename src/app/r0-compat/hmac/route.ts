import { createPortalNonce, r0CompatFunctionPath, signPortalHmac } from "@/server/r0-compat/hmac";
import { readR0CompatEnvironment } from "@/server/r0-compat/env";

const maximumBodyBytes = 4096;
const maximumResponseBytes = 64 * 1024;
const upstreamTimeoutMilliseconds = 5000;

class BodyTooLargeError extends Error {}

function jsonResponse(body: Record<string, unknown>, status: number) {
  return Response.json(body, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

function allowedOrigin(request: Request): string | null {
  try {
    const url = new URL(process.env.SITE_URL || request.url);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return !url.username &&
      !url.password &&
      (url.protocol === "https:" || (url.protocol === "http:" && local))
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

function isSameOriginRequest(request: Request): boolean {
  const expected = allowedOrigin(request);
  if (!expected) return false;

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite !== null && fetchSite !== "same-origin" && fetchSite !== "none") {
    return false;
  }

  const origin = request.headers.get("origin");
  if (origin !== null) {
    try {
      if (new URL(origin).origin !== expected) return false;
    } catch {
      return false;
    }
  }

  const host = request.headers.get("host");
  if (host !== null && host.trim().toLowerCase() !== new URL(expected).host.toLowerCase()) {
    return false;
  }

  return true;
}

async function readBoundedBytes(
  body: ReadableStream<Uint8Array> | null,
  maximumBytes: number,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!body) return new Uint8Array();
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maximumBytes) {
        await reader.cancel().catch(() => undefined);
        throw new BodyTooLargeError();
      }
      const copy = new Uint8Array(value.byteLength);
      copy.set(value);
      chunks.push(copy);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function parseBoundedJson(response: Response, maximumBytes: number): Promise<unknown> {
  const declaredLength = response.headers.get("content-length");
  if (
    declaredLength !== null &&
    /^\d+$/u.test(declaredLength) &&
    Number(declaredLength) > maximumBytes
  ) {
    await response.body?.cancel().catch(() => undefined);
    return { code: "invalid_upstream_response" };
  }
  try {
    const bytes = await readBoundedBytes(response.body, maximumBytes);
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
  } catch {
    return { code: "invalid_upstream_response" };
  }
}

export async function POST(request: Request) {
  let environment;
  try {
    environment = readR0CompatEnvironment();
  } catch {
    return jsonResponse({ code: "r0_hmac_fixture_disabled" }, 503);
  }

  if (!environment.endpoint || environment.deploymentEnvironment === "production") {
    return jsonResponse({ code: "r0_hmac_fixture_disabled" }, 503);
  }

  if (!isSameOriginRequest(request)) {
    return jsonResponse({ code: "cross_origin_request" }, 403);
  }

  if (
    request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() !==
    "application/json"
  ) {
    return jsonResponse({ code: "invalid_request" }, 415);
  }

  const declaredLength = request.headers.get("content-length");
  if (
    declaredLength !== null &&
    /^\d+$/u.test(declaredLength) &&
    Number(declaredLength) > maximumBodyBytes
  ) {
    return jsonResponse({ code: "body_too_large" }, 413);
  }

  let rawBody: Uint8Array<ArrayBuffer>;
  try {
    rawBody = await readBoundedBytes(request.body, maximumBodyBytes);
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return jsonResponse({ code: "body_too_large" }, 413);
    }
    return jsonResponse({ code: "invalid_request" }, 400);
  }

  try {
    const signed = await signPortalHmac({
      rawBody,
      keyId: environment.keyId!,
      secret: environment.secret!,
      timestamp: Math.floor(Date.now() / 1000),
      nonce: createPortalNonce(),
    });
    const target = new URL(r0CompatFunctionPath, environment.endpoint);
    const response = await fetch(target, {
      method: "POST",
      body: rawBody,
      headers: {
        ...signed.headers,
        accept: "application/json",
        apikey: environment.publishableKey!,
        "content-type": "application/json",
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(upstreamTimeoutMilliseconds),
    });
    const payload = await parseBoundedJson(response, maximumResponseBytes);

    return jsonResponse(
      {
        code: response.ok ? "r0_hmac_fixture_ok" : "r0_hmac_fixture_rejected",
        upstreamStatus: response.status,
        payload,
      },
      response.ok ? 200 : 502,
    );
  } catch {
    return jsonResponse({ code: "r0_hmac_fixture_unavailable" }, 503);
  }
}
