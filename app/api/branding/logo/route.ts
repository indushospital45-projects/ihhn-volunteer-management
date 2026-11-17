import { NextResponse } from "next/server";
import { getLogo } from "@/lib/branding";

// Public: the logo is also shown on the sign-in page.
export async function GET(req: Request) {
  const logo = await getLogo();
  if (!logo) return new NextResponse("Not found", { status: 404 });
  const versioned = new URL(req.url).searchParams.has("v");
  return new NextResponse(new Uint8Array(Buffer.from(logo.data, "base64")), {
    headers: {
      "Content-Type": logo.mime,
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=300",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
