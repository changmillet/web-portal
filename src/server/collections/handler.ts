import "server-only";
import { collectionSummaryRequestSchema } from "@/lib/collection-summaries";
import { readSameOriginJsonBody } from "@/server/bff-request";
import { resolveCollectionSummaries } from "./summaries";

const maximumBodyBytes = 4096;
function respond(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
}

export function createCollectionSummaryHandler(resolve = resolveCollectionSummaries) {
  return async (request: Request) => {
    const bodyResult = await readSameOriginJsonBody(request, {
      maximumBytes: maximumBodyBytes,
    });
    if (!bodyResult.ok) return respond({ code: bodyResult.code }, bodyResult.status);
    let input;
    try {
      input = collectionSummaryRequestSchema.parse(
        JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bodyResult.rawBody)),
      );
    } catch {
      return respond({ code: "invalid_request" }, 400);
    }
    try {
      return respond(await resolve(input, request.signal));
    } catch {
      return respond({ code: "temporarily_unavailable" }, 503);
    }
  };
}
