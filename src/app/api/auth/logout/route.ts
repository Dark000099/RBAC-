// /api/auth/logout — ends the session.
import { NextResponse } from "next/server";
import { clearSession, getCurrentUser } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { Action, Resource, Verdict } from "@prisma/client";

export async function POST() {
  const user = await getCurrentUser();
  if (user) {
    await writeAudit({
      userId: user.id,
      username: user.username,
      role: user.role,
      action: Action.LOGOUT,
      resource: Resource.SESSION,
      verdict: Verdict.ALLOW,
      reason: `LOGOUT — ${user.name} logged out`,
    });
  }
  await clearSession();
  return NextResponse.json({ ok: true });
}
