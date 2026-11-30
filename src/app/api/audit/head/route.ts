// /api/audit/head — newest audit event id, used by the live audit feed.
// Deliberately not audited: the UI polls it, and every poll would otherwise
// add a VIEW/AUDIT row to the very log it reports.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { getEffectiveMatrix } from "@/lib/permissions";
import { checkPermission } from "@/lib/rbac";
import { Action, Resource } from "@prisma/client";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Not authenticated." }, { status: 401 });
  }
  if (user.mustChangePassword) {
    return NextResponse.json(
      { ok: false, error: "Change your temporary password before continuing." },
      { status: 403 },
    );
  }

  const allowed = checkPermission(
    user.role,
    Action.VIEW,
    Resource.AUDIT,
    await getEffectiveMatrix(),
  ).allowed;
  if (!allowed) {
    return NextResponse.json(
      { ok: false, error: "DENIED: insufficient permission" },
      { status: 403 },
    );
  }

  const head = await db.auditLog.findFirst({
    where: { NOT: { action: Action.VIEW, resource: Resource.AUDIT } },
    orderBy: { timestamp: "desc" },
    select: { id: true, timestamp: true },
  });

  return NextResponse.json({
    ok: true,
    id: head?.id ?? null,
    timestamp: head?.timestamp.toISOString() ?? null,
  });
}
