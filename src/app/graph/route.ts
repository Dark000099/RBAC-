import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { isLocalhostRequest } from "@/lib/local-only";
import { getCurrentUser } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { Action, Resource, Verdict } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let htmlPromise: Promise<string> | undefined;

function graphHtml() {
  htmlPromise ??= readFile(
    path.join(process.cwd(), "src", "app", "graph", "rbac-3d.html"),
    "utf8",
  );
  return htmlPromise;
}

export async function GET(request: Request) {
  if (!isLocalhostRequest(request)) {
    return NextResponse.json(
      { ok: false, error: "The policy graph is available only from localhost." },
      { status: 403 },
    );
  }

  const user = await getCurrentUser();
  await writeAudit({
    userId: user?.id ?? null,
    username: user?.username ?? "(anonymous)",
    role: user?.role ?? null,
    action: Action.VIEW,
    resource: Resource.PERMISSIONS,
    verdict: Verdict.ALLOW,
    reason: "POLICY GRAPH VIEWED",
  });

  return new NextResponse(await graphHtml(), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}
