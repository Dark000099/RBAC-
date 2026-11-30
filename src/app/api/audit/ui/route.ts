// /api/audit/ui — records a meaningful UI click in the audit log.
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { normalizeClickLabel } from "@/lib/click-audit";
import { Action, Resource, Verdict } from "@prisma/client";

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  const body = await req.json().catch(() => ({}));
  const label = normalizeClickLabel(typeof body?.label === "string" ? body.label : "");
  const resource = typeof body?.resource === "string" ? body.resource : "";

  if (!user) {
    await writeAudit({
      userId: null,
      username: "(anonymous)",
      role: null,
      action: Action.CLICK,
      resource: Resource.AUDIT,
      verdict: Verdict.DENY,
      reason: "DENIED: not authenticated",
    });
    return NextResponse.json({ ok: false, error: "Not authenticated." }, { status: 401 });
  }

  if (!Object.values(Resource).includes(resource as Resource)) {
    return NextResponse.json({ ok: false, error: "Unknown resource." }, { status: 400 });
  }
  if (!label) {
    return NextResponse.json({ ok: false, error: "Label is required." }, { status: 400 });
  }

  await writeAudit({
    userId: user.id,
    username: user.username,
    role: user.role,
    action: Action.CLICK,
    resource: resource as Resource,
    resourceId: null,
    verdict: Verdict.ALLOW,
    reason: `UI — clicked "${label}"`,
  });
  return NextResponse.json({ ok: true });
}
