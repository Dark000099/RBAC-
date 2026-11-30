import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { writeAudit, writeOutcome } from "@/lib/audit";
import { requestView } from "@/lib/account-service";
import { Action, Resource } from "@prisma/client";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_req: Request, ctx: Ctx) {
  const auth = await authorize(Action.EDIT, Resource.PASSWORD_REQUESTS);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const request = await db.passwordRequest.findUnique({
    where: { id },
    include: { user: { select: { id: true, username: true, name: true, role: true } } },
  });
  if (!request) {
    await writeOutcome(auth.user, {
      action: Action.EDIT,
      resource: Resource.PASSWORD_REQUESTS,
      resourceId: id,
      verdict: "DENY",
      reason: `FAILED: password request ${id} not found`,
    });
    return NextResponse.json({ ok: false, error: "Password request not found." }, { status: 404 });
  }
  if (request.status !== "PENDING") {
    await writeOutcome(auth.user, {
      action: Action.EDIT,
      resource: Resource.PASSWORD_REQUESTS,
      resourceId: id,
      verdict: "DENY",
      reason: `FAILED: password request ${id} is ${request.status}, not PENDING`,
    });
    return NextResponse.json({ ok: false, error: "Only pending requests can be rejected." }, { status: 409 });
  }

  const updated = await db.passwordRequest.update({
    where: { id },
    data: {
      status: "REJECTED",
      activeKey: null,
      temporaryPasswordHash: null,
      temporaryPasswordCiphertext: null,
      temporaryPasswordExpiresAt: null,
      resolvedAt: new Date(),
      resolvedById: auth.user.id,
      reason: "Rejected by administrator",
    },
    include: { user: { select: { id: true, username: true, name: true, role: true } } },
  });
  await writeAudit({
    userId: auth.user.id,
    username: auth.user.username,
    role: auth.user.role,
    action: Action.EDIT,
    resource: Resource.PASSWORD_REQUESTS,
    resourceId: request.id,
    verdict: "ALLOW",
    reason: `PASSWORD REQUEST REJECTED — username=${request.user.username}`,
  });
  return NextResponse.json({ ok: true, request: requestView(updated) });
}
