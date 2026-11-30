import { NextResponse } from "next/server";
import { getGraphPayload } from "@/lib/graph";
import { isLocalhostRequest } from "@/lib/local-only";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isLocalhostRequest(request)) {
    return NextResponse.json(
      { ok: false, error: "The policy graph is available only from localhost." },
      { status: 403 },
    );
  }

  return NextResponse.json(await getGraphPayload(), {
    headers: { "Cache-Control": "no-store" },
  });
}
