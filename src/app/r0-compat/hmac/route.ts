import { readBoundedStreamBytes, readSameOriginJsonBody } from "@/server/bff-request";
import { createPortalNonce, r0CompatFunctionPath, signPortalHmac } from "@/server/r0-compat/hmac";
import { readR0CompatEnvironment } from "@/server/r0-compat/env";

const maximumBodyBytes = 4096;
const maximumResponseBytes = 64 * 1024;
const upstreamTimeoutMilliseconds = 5000;

function jsonResponse(body: Record<string, unknown>, status: number) {
  return Response.json(body, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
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
    const bytes = await readBoundedStreamBytes(response.body, maximumBytes);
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

  const bodyResult = await readSameOriginJsonBody(request, {
    maximumBytes: maximumBodyBytes,
    allowEmpty: true,
    checkHost: true,
  });
  if (!bodyResult.ok) {
    return jsonResponse({ code: bodyResult.code }, bodyResult.status);
  }
  const rawBody = bodyResult.rawBody;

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
