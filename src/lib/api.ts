import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { ApiError } from "./errors";
import { errorToLog, logger } from "./logger";

export type RouteContext<P = Record<string, string>> = { params: Promise<P> };

type Handler = (req: NextRequest) => Promise<Response>;

export function requestId(req: NextRequest): string {
  return req.headers.get("x-request-id") ?? crypto.randomUUID();
}

export function json<T>(data: T, init?: ResponseInit) {
  const res = NextResponse.json(data, init);
  res.headers.set("Cache-Control", "no-store, max-age=0");
  return res;
}

export function fail(
  code: string,
  message: string,
  status: number,
  details?: unknown,
  reqId?: string,
) {
  return json({ error: { code, message, details, requestId: reqId } }, { status });
}

/**
 * Same-origin guard for mutating requests. Combined with SameSite=Lax session
 * cookies this closes the CSRF gap without a token round-trip.
 */
function assertSameOrigin(req: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser clients (curl, tests) have no Origin
  try {
    const originHost = new URL(origin).host;
    const targetHost = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (!targetHost || originHost !== targetHost) {
      throw new ApiError("FORBIDDEN", "Cross-origin request blocked.");
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError("FORBIDDEN", "Invalid Origin header.");
  }
}

export function withApi(
  handler: Handler,
  options: { internal?: boolean } = {},
): Handler {
  return async (req: NextRequest) => {
    const reqId = requestId(req);
    const started = Date.now();
    const route = new URL(req.url).pathname;
    const log = logger.child({ requestId: reqId, route, method: req.method });

    try {
      if (!options.internal) assertSameOrigin(req);
      const response = await handler(req);
      response.headers.set("x-request-id", reqId);
      log.debug("request.completed", { status: response.status, ms: Date.now() - started });
      return response;
    } catch (err) {
      if (err instanceof ZodError) {
        log.warn("request.validation_failed", { issues: err.issues.length });
        return fail("VALIDATION_ERROR", "Request validation failed.", 422, {
          fields: flattenZod(err),
        }, reqId);
      }
      if (err instanceof ApiError) {
        log.warn("request.rejected", { code: err.code, message: err.message });
        return fail(err.code, err.message, err.status, err.details, reqId);
      }
      if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === "P2002") {
          log.warn("request.unique_conflict", { target: err.meta?.target });
          return fail("CONFLICT", "That record already exists.", 409, {
            target: err.meta?.target,
          }, reqId);
        }
        if (err.code === "P2025") {
          return fail("NOT_FOUND", "The requested record no longer exists.", 404, undefined, reqId);
        }
      }
      log.error("request.unhandled", { ...errorToLog(err), ms: Date.now() - started });
      return fail("INTERNAL", "Something went wrong on our side. Please try again.", 500, undefined, reqId);
    }
  };
}

function flattenZod(err: ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of err.issues) {
    const path = issue.path.join(".") || "_root";
    if (!fields[path]) fields[path] = issue.message;
  }
  return fields;
}

export async function parseBody<T>(req: NextRequest, schema: { parse: (v: unknown) => T }): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw ApiError.badRequest("Request body must be valid JSON.");
  }
  return schema.parse(raw);
}

/** For endpoints where the body is optional (e.g. submit / cancel actions). */
export async function parseOptionalBody<T>(
  req: NextRequest,
  schema: { parse: (v: unknown) => T },
): Promise<T> {
  const text = await req.text();
  if (!text.trim()) return schema.parse({});
  try {
    return schema.parse(JSON.parse(text));
  } catch (error) {
    if (error instanceof SyntaxError) throw ApiError.badRequest("Request body must be valid JSON.");
    throw error;
  }
}

export function searchParams(req: NextRequest) {
  return new URL(req.url).searchParams;
}

export function bearer(req: NextRequest): string | null {
  const header = req.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice(7).trim();
}
