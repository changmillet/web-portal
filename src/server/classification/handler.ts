import "server-only";
import { classificationPageMatches } from "@/lib/classification-navigation";
import { readSameOriginJsonBody } from "@/server/bff-request";
import { classificationRequestSchema, readClassificationBranch } from "./navigation";

const maximumRequestBytes = 8192;
const maximumResponseBytes = 64 * 1024;
function respond(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    // Public RPC data retains its 30s cache. This query-specific POST envelope is not a CDN page.
    headers: {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

/** Internal, anonymous, read-only adapter for a single classification branch. */
export function createClassificationHandler(read = readClassificationBranch) {
  return async (request: Request) => {
    const bodyResult = await readSameOriginJsonBody(request, {
      maximumBytes: maximumRequestBytes,
    });
    if (!bodyResult.ok) return respond({ code: bodyResult.code }, bodyResult.status);
    let input;
    try {
      input = classificationRequestSchema.parse(
        JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bodyResult.rawBody)),
      );
    } catch {
      return respond({ code: "invalid_request" }, 400);
    }
    if (request.signal.aborted) return respond({ code: "request_cancelled" }, 408);
    try {
      const page = await read(input);
      if (
        !classificationPageMatches(page, input) ||
        new TextEncoder().encode(JSON.stringify(page)).byteLength > maximumResponseBytes
      )
        return respond({ code: "temporarily_unavailable" }, 503);
      return respond(page);
    } catch {
      return respond({ code: "temporarily_unavailable" }, 503);
    }
  };
}
