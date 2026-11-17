import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { login } from "@/lib/auth";
import { errorResponse } from "@/lib/api";

const schema = z.object({ email: z.string().trim().min(1).max(254), password: z.string().min(1).max(200) });

export async function POST(req: NextRequest) {
  try {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
    if (origin && new URL(origin).host !== host) return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
    const result = await login(parsed.data.email, parsed.data.password);
    if (!result.ok) return NextResponse.json({ error: result.message }, { status: 401 });
    return NextResponse.json({ ok: true, mustChangePassword: result.mustChangePassword });
  } catch (err) {
    return errorResponse(err);
  }
}
