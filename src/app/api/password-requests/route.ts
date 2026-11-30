import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { writeAudit, writeOutcome } from "@/lib/audit";
import {
  ApiError,
  createPendingRequest,
  expireStaleRequests,
  requestView,
} from "@/lib/account-service";
import { Action, Resource } from "@prisma/client";

const requestInclude = {
  user: { select: { id: true, username: true, name: true, role: true } },
} as const;

export async function GET() {
  const auth = await authorize(Action.VIEW, Resource.PASSWORD_REQUESTS);
  if (!auth.ok) return auth.response;

  await expireStaleRequests();
  const requests = await db.passwordRequest.findMany({
    where: auth.user.role === "ADMIN" ? undefined : { userId: auth.user.id },
    orderBy: { requestedAt: "desc" },
    include: requestInclude,
  });
  return NextResponse.json({ ok: true, requests: requests.map(requestView) });
}

export async function POST() {
  const auth = await authorize(Action.ADD, Resource.PASSWORD_REQUESTS);
  if (!auth.ok) return auth.response;

  try {
    const request = await createPendingRequest(
      auth.user.id,
      auth.user.role === "FACULTY" ? "FACULTY" : "STUDENT",
    );
    await writeAudit({
      userId: auth.user.id,
      username: auth.user.username,
      role: auth.user.role,
      action: Action.ADD,
      resource: Resource.PASSWORD_REQUESTS,
      resourceId: request.id,
      verdict: "ALLOW",
      reason: `PASSWORD RESET REQUESTED — username=${request.user.username}`,
    });
    return NextResponse.json({ ok: true, request: requestView(request) });
  } catch (error) {
    if (error instanceof ApiError) {
      await writeOutcome(auth.user, {
        action: Action.ADD,
        resource: Resource.PASSWORD_REQUESTS,
        verdict: "DENY",
        reason: `FAILED: ${error.message}`,
      });
      return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    }
    throw error;
  }
}
