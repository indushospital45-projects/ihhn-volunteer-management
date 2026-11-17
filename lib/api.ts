import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodTypeAny, type output } from "zod";
import { getCurrentUser } from "./auth";
import type { SessionUser } from "./permissions";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

export const forbidden = (msg = "You do not have permission to do this.") => new ApiError(403, msg);
export const notFound = (what = "Record") => new ApiError(404, `${what} not found.`);
export const badRequest = (msg: string, fieldErrors?: Record<string, string>) => new ApiError(400, msg, fieldErrors);

function pgMessage(err: { code?: string; constraint?: string; message?: string; detail?: string }): ApiError | null {
  switch (err.code) {
    case "23505": {
      const c = err.constraint || "";
      if (c.includes("email")) return new ApiError(409, "A record with this email address already exists.", { email: "Already in use" });
      if (c.includes("name")) return new ApiError(409, "A record with this name already exists.", { name: "Already exists" });
      if (c.includes("leadership_active")) return new ApiError(409, "This person already holds this role in this unit.");
      if (c.includes("program_assoc")) return new ApiError(409, "This program is already linked to that unit.");
      return new ApiError(409, "This record already exists.");
    }
    case "23503":
    case "23001": // ON DELETE RESTRICT
      return new ApiError(409, "This record is linked to other records and cannot be changed this way.");
    case "23514":
      return new ApiError(400, err.message?.includes("does not belong") ? "The sub-chapter does not belong to the selected main chapter." : "Some values are not allowed.");
    case "22P02":
      return new ApiError(400, "Invalid identifier.");
    default:
      return null;
  }
}

export function errorResponse(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json({ error: err.message, fieldErrors: err.fieldErrors }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return NextResponse.json({ error: "Please correct the highlighted fields.", fieldErrors: zodFieldErrors(err) }, { status: 422 });
  }
  if (err && typeof err === "object" && "code" in err) {
    const mapped = pgMessage(err as { code?: string });
    if (mapped) return NextResponse.json({ error: mapped.message, fieldErrors: mapped.fieldErrors }, { status: mapped.status });
  }
  console.error("[api] unexpected error", err);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export function zodFieldErrors(err: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export async function parseJson<S extends ZodTypeAny>(req: NextRequest, schema: S): Promise<output<S>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw badRequest("Request body must be valid JSON.");
  }
  return schema.parse(body);
}

/** Rejects cross-site state-changing requests (defence in depth on top of SameSite cookies). */
function checkOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  try {
    if (new URL(origin).host !== host) throw forbidden("Cross-site request blocked.");
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw forbidden("Cross-site request blocked.");
  }
}

interface Ctx {
  req: NextRequest;
  user: SessionUser;
}

async function run(req: NextRequest, fn: (user: SessionUser) => Promise<unknown>, allowPasswordChange: boolean) {
  try {
    if (req.method !== "GET" && req.method !== "HEAD") checkOrigin(req);
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, "Your session has expired. Please sign in again.");
    if (user.mustChangePassword && !allowPasswordChange) throw new ApiError(403, "Please change your password first.");
    const result = await fn(user);
    if (result instanceof Response) return result;
    return NextResponse.json(result ?? { ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Authenticated route handler without dynamic params. */
export function route(handler: (ctx: Ctx) => Promise<unknown>, opts: { allowPasswordChange?: boolean } = {}) {
  return (req: NextRequest) => run(req, (user) => handler({ req, user }), !!opts.allowPasswordChange);
}

/** Authenticated route handler for /[id] routes. */
export function routeWithId(handler: (ctx: Ctx & { id: string }) => Promise<unknown>) {
  return async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    return run(
      req,
      (user) => {
        if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound();
        return handler({ req, user, id });
      },
      false,
    );
  };
}
