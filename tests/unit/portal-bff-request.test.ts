import { afterEach, describe, expect, it, vi } from "vitest";

import {
  expectedSameOrigin,
  isJsonContentType,
  isSameOriginRequest,
  PortalBodyTooLargeError,
  readBoundedStreamBytes,
  readSameOriginJsonBody,
} from "@/server/bff-request";

function postRequest(
  body: BodyInit | null,
  headers: HeadersInit = { "content-type": "application/json" },
  url = "https://portal.example/internal/test",
) {
  const init: RequestInit & { duplex?: "half" } = {
    method: "POST",
    headers,
    body,
  };
  if (body instanceof ReadableStream) {
    init.duplex = "half";
  }
  return new Request(url, init);
}

describe("shared BFF request guard", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("derives allowed origin from SITE_URL or request URL and fails closed on unsafe origins", () => {
    vi.stubEnv("SITE_URL", "https://portal.example/path");
    expect(expectedSameOrigin(postRequest("{}"))).toBe("https://portal.example");

    vi.stubEnv("SITE_URL", "http://127.0.0.1:3000");
    expect(expectedSameOrigin(postRequest("{}"))).toBe("http://127.0.0.1:3000");

    vi.stubEnv("SITE_URL", "http://insecure.example");
    expect(expectedSameOrigin(postRequest("{}"))).toBeNull();

    vi.stubEnv("SITE_URL", "https://user:pass@portal.example");
    expect(expectedSameOrigin(postRequest("{}"))).toBeNull();

    vi.stubEnv("SITE_URL", "");
    expect(expectedSameOrigin(postRequest("{}", {}, "https://portal.example/api"))).toBe(
      "https://portal.example",
    );
  });

  it("rejects cross-site, same-site, null, and foreign origins plus mismatched hosts when enabled", () => {
    vi.stubEnv("SITE_URL", "https://portal.example");

    expect(
      isSameOriginRequest(
        postRequest("{}", {
          "content-type": "application/json",
          origin: "https://portal.example",
          "sec-fetch-site": "same-origin",
        }),
      ),
    ).toBe(true);
    expect(
      isSameOriginRequest(
        postRequest("{}", {
          "content-type": "application/json",
          "sec-fetch-site": "none",
        }),
      ),
    ).toBe(true);

    for (const fetchSite of ["cross-site", "same-site", "CROSS-SITE"]) {
      expect(
        isSameOriginRequest(
          postRequest("{}", {
            "content-type": "application/json",
            origin: "https://portal.example",
            "sec-fetch-site": fetchSite,
          }),
        ),
      ).toBe(false);
    }

    expect(
      isSameOriginRequest(
        postRequest("{}", {
          "content-type": "application/json",
          origin: "https://attacker.example",
        }),
      ),
    ).toBe(false);
    expect(
      isSameOriginRequest(
        postRequest("{}", {
          "content-type": "application/json",
          origin: "null",
        }),
      ),
    ).toBe(false);
    expect(
      isSameOriginRequest(
        postRequest("{}", {
          "content-type": "application/json",
          host: "attacker.example",
        }),
        { checkHost: true },
      ),
    ).toBe(false);
  });

  it("validates application/json media type with optional parameters", () => {
    expect(isJsonContentType(postRequest("{}", { "content-type": "application/json" }))).toBe(true);
    expect(
      isJsonContentType(postRequest("{}", { "content-type": "Application/JSON; charset=utf-8" })),
    ).toBe(true);
    expect(isJsonContentType(postRequest("{}", { "content-type": "text/plain" }))).toBe(false);
    expect(isJsonContentType(postRequest("{}", {}))).toBe(false);
  });

  it("cancels chunked streams immediately when exceeding the byte cap", async () => {
    let pulls = 0;
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        controller.enqueue(new Uint8Array(64));
      },
      cancel() {
        cancelled = true;
      },
    });

    await expect(readBoundedStreamBytes(stream, 100)).rejects.toBeInstanceOf(
      PortalBodyTooLargeError,
    );
    expect(cancelled).toBe(true);
    expect(pulls).toBe(2);
  });

  it("returns structured 403, 415, 413, and 400 results before returning bounded bytes", async () => {
    vi.stubEnv("SITE_URL", "https://portal.example");

    await expect(
      readSameOriginJsonBody(
        postRequest("{}", {
          "content-type": "application/json",
          "sec-fetch-site": "cross-site",
        }),
        { maximumBytes: 128 },
      ),
    ).resolves.toEqual({
      ok: false,
      status: 403,
      code: "cross_origin_request",
      errorCode: "cross_origin_request",
    });

    await expect(
      readSameOriginJsonBody(postRequest("{}", { "content-type": "text/plain" }), {
        maximumBytes: 128,
      }),
    ).resolves.toEqual({
      ok: false,
      status: 415,
      code: "invalid_request",
      errorCode: "unsupported_media_type",
    });

    await expect(
      readSameOriginJsonBody(
        postRequest("{}", {
          "content-type": "application/json",
          "content-length": "129",
        }),
        { maximumBytes: 128 },
      ),
    ).resolves.toEqual({
      ok: false,
      status: 413,
      code: "body_too_large",
      errorCode: "body_too_large",
    });

    await expect(readSameOriginJsonBody(postRequest(null), { maximumBytes: 128 })).resolves.toEqual(
      {
        ok: false,
        status: 400,
        code: "invalid_request",
        errorCode: "invalid_request",
      },
    );

    const allowedEmpty = await readSameOriginJsonBody(postRequest(null), {
      maximumBytes: 128,
      allowEmpty: true,
    });
    expect(allowedEmpty.ok).toBe(true);
    expect(allowedEmpty.ok ? allowedEmpty.rawBody.byteLength : -1).toBe(0);

    const ok = await readSameOriginJsonBody(postRequest('{"ok":true}'), { maximumBytes: 128 });
    expect(ok.ok).toBe(true);
    expect(ok.ok ? new TextDecoder().decode(ok.rawBody) : "").toBe('{"ok":true}');
  });
});
