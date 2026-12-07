import { readSameOriginJsonBody } from "@/server/bff-request";
import {
  PortalLciaInputError,
  queryPublishedLciaRaw,
  type PublishedLciaResult,
} from "@/server/lcia/client";
import {
  createPortalCorrelationId,
  defaultPortalTelemetryLogger,
  emitPortalTelemetry,
  portalLatencyMilliseconds,
  type PortalTelemetryEvent,
  type PortalTelemetryLogger,
} from "@/server/telemetry/logger";

const maximumBodyBytes = 16 * 1024;

function responseBody(result: PublishedLciaResult) {
  return {
    schemaVersion: "portal.lcia-bff.v1" as const,
    status: result.status,
    data: result.data,
  };
}

function jsonResponse(body: Record<string, unknown>, status: number, correlationId: string) {
  return Response.json(body, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-portal-correlation-id": correlationId,
    },
  });
}

type PortalLciaRouteDependencies = {
  logger?: PortalTelemetryLogger;
  query?: typeof queryPublishedLciaRaw;
  correlationId?: () => string;
  now?: () => number;
  telemetryEnvironment?: Record<string, string | undefined>;
};

export function createPortalLciaPostHandler(dependencies: PortalLciaRouteDependencies = {}) {
  const logger = dependencies.logger ?? defaultPortalTelemetryLogger;
  const query = dependencies.query ?? queryPublishedLciaRaw;
  const now = dependencies.now ?? (() => performance.now());
  const telemetryEnvironment = dependencies.telemetryEnvironment ?? process.env;

  return async function portalLciaPost(request: Request): Promise<Response> {
    const startedAt = now();
    const correlationId = createPortalCorrelationId(
      request.headers.get("x-portal-correlation-id") ?? undefined,
      dependencies.correlationId,
    );
    const respond = (
      body: Record<string, unknown>,
      httpStatus: number,
      status: PortalTelemetryEvent["status"],
      errorCode: PortalTelemetryEvent["errorCode"],
      rowCount: number | null,
      backend: PortalTelemetryEvent["backend"],
    ) => {
      emitPortalTelemetry(
        logger,
        {
          correlationId,
          routeFamily: "lcia_bff",
          rpcName: null,
          cachePolicy: "no-store",
          cacheHit: "unknown",
          backend,
          latencyMs: portalLatencyMilliseconds(startedAt, now()),
          rowCount,
          status,
          errorCode,
        },
        telemetryEnvironment,
      );
      return jsonResponse(body, httpStatus, correlationId);
    };

    const bodyResult = await readSameOriginJsonBody(request, {
      maximumBytes: maximumBodyBytes,
    });
    if (!bodyResult.ok) {
      return respond(
        { code: bodyResult.code },
        bodyResult.status,
        "rejected",
        bodyResult.errorCode,
        0,
        "portal_bff",
      );
    }

    try {
      const result = await query(bodyResult.rawBody, { correlationId, signal: request.signal });
      if (result.status === "available") {
        return respond(
          responseBody(result),
          200,
          "ok",
          null,
          result.data.rows.length,
          "portal_edge_lcia",
        );
      }
      if (result.status === "unavailable") {
        return respond(responseBody(result), 200, "unavailable", null, 0, "portal_edge_lcia");
      }
      return respond(
        responseBody(result),
        503,
        "temporarily_unavailable",
        "lcia_temporarily_unavailable",
        null,
        "portal_edge_lcia",
      );
    } catch (error) {
      if (error instanceof PortalLciaInputError) {
        return respond(
          { code: "invalid_request" },
          400,
          "rejected",
          "invalid_request",
          0,
          "portal_bff",
        );
      }
      return respond(
        { code: "lcia_temporarily_unavailable" },
        503,
        "error",
        "lcia_temporarily_unavailable",
        null,
        "portal_edge_lcia",
      );
    }
  };
}

const defaultPostHandler = createPortalLciaPostHandler();

export async function POST(request: Request) {
  return defaultPostHandler(request);
}
