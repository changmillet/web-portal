import { afterEach, describe, expect, it, vi } from "vitest";

import hmacFixture from "../fixtures/hmac/portal-hmac-v1.json";

import { POST } from "@/app/r0-compat/hmac/route";

const configuredEnv = {
  PORTAL_DEPLOYMENT_ENV: "preview",
  SITE_URL: "https://portal.example",
  R0_COMPAT_EDGE_ENDPOINT: "https://project.supabase.co",
  R0_COMPAT_KEY_ID: hmacFixture.keyId,
  R0_COMPAT_HMAC_SECRET: hmacFixture.secret,
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abcdefghijklmnopqrstuvwxyz",
};

function stubConfiguredEnv(overrides: Record<string, string | undefined> = {}) {
  for (const [key, value] of Object.entries({ ...configuredEnv, ...overrides })) {
    vi.stubEnv(key, value ?? "");
  }
}

function makeRequest(
  body: BodyInit | null = JSON.stringify({ probe: true }),
  headers: HeadersInit = { "content-type": "application/json" },
) {
  const init: RequestInit & { duplex?: "half" } = {
    method: "POST",
    headers,
    body,
  };
  if (body instanceof ReadableStream) {
    init.duplex = "half";
  }
  return new Request("https://portal.example/r0-compat/hmac", init);
}

describe("/r0-compat/hmac probe route hardening", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("stays disabled by default, on partial config, and in production", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    vi.stubEnv("R0_COMPAT_EDGE_ENDPOINT", "");
    vi.stubEnv("R0_COMPAT_KEY_ID", "");
    vi.stubEnv("R0_COMPAT_HMAC_SECRET", "");
    const disabled = await POST(makeRequest());
    expect(disabled.status).toBe(503);
    expect(await disabled.json()).toEqual({ code: "r0_hmac_fixture_disabled" });

    vi.stubEnv("R0_COMPAT_EDGE_ENDPOINT", "https://project.supabase.co");
    const partial = await POST(makeRequest());
    expect(partial.status).toBe(503);
    expect(await partial.json()).toEqual({ code: "r0_hmac_fixture_disabled" });

    stubConfiguredEnv({ PORTAL_DEPLOYMENT_ENV: "production" });
    const prod = await POST(makeRequest());
    expect(prod.status).toBe(503);
    expect(await prod.json()).toEqual({ code: "r0_hmac_fixture_disabled" });

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("enforces same-origin, host, and JSON content-type checks when enabled", async () => {
    stubConfiguredEnv();
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const crossOrigin = await POST(
      makeRequest(JSON.stringify({ probe: true }), {
        "content-type": "application/json",
        origin: "https://attacker.example",
      }),
    );
    expect(crossOrigin.status).toBe(403);
    expect(await crossOrigin.json()).toEqual({ code: "cross_origin_request" });

    const nullOrigin = await POST(
      makeRequest(JSON.stringify({ probe: true }), {
        "content-type": "application/json",
        origin: "null",
      }),
    );
    expect(nullOrigin.status).toBe(403);

    for (const fetchSite of ["cross-site", "same-site"]) {
      const rejectedSite = await POST(
        makeRequest(JSON.stringify({ probe: true }), {
          "content-type": "application/json",
          "sec-fetch-site": fetchSite,
        }),
      );
      expect(rejectedSite.status).toBe(403);
    }

    const wrongHost = await POST(
      makeRequest(JSON.stringify({ probe: true }), {
        "content-type": "application/json",
        host: "attacker.example",
      }),
    );
    expect(wrongHost.status).toBe(403);

    const wrongMediaType = await POST(
      makeRequest("probe=1", {
        "content-type": "text/plain",
        origin: "https://portal.example",
      }),
    );
    expect(wrongMediaType.status).toBe(415);
    expect(await wrongMediaType.json()).toEqual({ code: "invalid_request" });

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("cancels chunked request bodies exceeding 4 KiB without buffering the full stream", async () => {
    stubConfiguredEnv();
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    let pulls = 0;
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        if (pulls <= 50) {
          controller.enqueue(new Uint8Array(2048));
        } else {
          controller.close();
        }
      },
      cancel() {
        cancelled = true;
      },
    });

    const response = await POST(
      makeRequest(stream, {
        "content-type": "application/json",
        origin: "https://portal.example",
        "sec-fetch-site": "same-origin",
      }),
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ code: "body_too_large" });
    expect(cancelled).toBe(true);
    expect(pulls).toBeLessThan(10);
    expect(fetchSpy).not.toHaveBeenCalled();

    const declaredOversized = await POST(
      makeRequest(JSON.stringify({ probe: true }), {
        "content-type": "application/json",
        "content-length": "4097",
        origin: "https://portal.example",
        "sec-fetch-site": "same-origin",
      }),
    );
    expect(declaredOversized.status).toBe(413);
    expect(await declaredOversized.json()).toEqual({ code: "body_too_large" });

    const bufferedOversized = await POST(
      makeRequest(JSON.stringify({ padding: "a".repeat(5000) }), {
        "content-type": "application/json",
        origin: "https://portal.example",
        "sec-fetch-site": "same-origin",
      }),
    );
    expect(bufferedOversized.status).toBe(413);
    expect(await bufferedOversized.json()).toEqual({ code: "body_too_large" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns 503 r0_hmac_fixture_unavailable when upstream fetch fails", async () => {
    stubConfiguredEnv();
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("upstream refused"));

    const response = await POST(
      makeRequest(JSON.stringify({ probe: true }), {
        "content-type": "application/json",
        origin: "https://portal.example",
        "sec-fetch-site": "same-origin",
      }),
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ code: "r0_hmac_fixture_unavailable" });
  });

  it("forwards fixed application/json with redirect:error and bounds upstream response bytes", async () => {
    stubConfiguredEnv();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ verified: true }, { status: 200 }));

    const ok = await POST(
      makeRequest(JSON.stringify({ probe: true }), {
        "content-type": "application/json; charset=utf-8",
        origin: "https://portal.example",
        "sec-fetch-site": "same-origin",
      }),
    );

    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(ok.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await ok.json()).toEqual({
      code: "r0_hmac_fixture_ok",
      upstreamStatus: 200,
      payload: { verified: true },
    });

    const [, init] = fetchSpy.mock.calls[0]!;
    expect(init?.redirect).toBe("error");
    expect(init?.cache).toBe("no-store");
    const outboundHeaders = new Headers(init?.headers);
    expect(outboundHeaders.get("content-type")).toBe("application/json");

    let responseCancelled = false;
    let responsePulls = 0;
    const hugeStream = new ReadableStream<Uint8Array>({
      pull(controller) {
        responsePulls += 1;
        if (responsePulls <= 100) {
          controller.enqueue(new Uint8Array(32 * 1024));
        } else {
          controller.close();
        }
      },
      cancel() {
        responseCancelled = true;
      },
    });
    fetchSpy.mockResolvedValueOnce(new Response(hugeStream, { status: 200 }));

    const oversizedResponse = await POST(
      makeRequest(JSON.stringify({ probe: true }), {
        "content-type": "application/json",
        origin: "https://portal.example",
      }),
    );

    expect(oversizedResponse.status).toBe(200);
    expect(await oversizedResponse.json()).toEqual({
      code: "r0_hmac_fixture_ok",
      upstreamStatus: 200,
      payload: { code: "invalid_upstream_response" },
    });
    expect(responseCancelled).toBe(true);
    expect(responsePulls).toBeLessThan(10);
  });
});
