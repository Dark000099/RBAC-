import { NextResponse } from "next/server";
import { authorize } from "@/lib/auth";
import { writeAudit, writeOutcome } from "@/lib/audit";
import { ApiError, issueDirectReset } from "@/lib/account-service";
import { validatePassword } from "@/lib/passwords";
import { Action, Resource } from "@prisma/client";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const auth = await authorize(Action.EDIT, Resource.ACCOUNTS);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => ({}));
  const temporaryPassword = typeof body.temporaryPassword === "string" ? body.temporaryPassword : "";
  const confirmTemporaryPassword = typeof body.confirmTemporaryPassword === "string" ? body.confirmTemporaryPassword : "";
  const { id } = await ctx.params;
  const fail = async (reason: string) => {
    await writeOutcome(auth.user, {
      action: Action.EDIT,
      resource: Resource.ACCOUNTS,
      resourceId: id,
      verdict: "DENY",
      reason: `FAILED: ${reason}`,
    });
    return NextResponse.json({ ok: false, error: reason }, { status: 400 });
  };

  if (!temporaryPassword) {
    return fail("Temporary password is required.");
  }
  const passwordError = validatePassword(temporaryPassword);
  if (passwordError) {
    return fail(passwordError);
  }
  if (temporaryPassword !== confirmTemporaryPassword) {
    return fail("Temporary passwords do not match.");
  }

  if (id === auth.user.id) {
    return fail("Use Settings to change your own password.");
  }

  try {
    const request = await issueDirectReset(id, auth.user.id, temporaryPassword);
    await writeAudit({
      userId: auth.user.id,
      username: auth.user.username,
      role: auth.user.role,
      action: Action.EDIT,
      resource: Resource.ACCOUNTS,
      resourceId: id,
      verdict: "ALLOW",
      reason: `TEMPORARY PASSWORD ISSUED — username=${request.user.username}`,
    });
    return NextResponse.json({
      ok: true,
      reset: true,
      expiresAt: request.temporaryPasswordExpiresAt?.toISOString() ?? null,
    });
  } catch (error) {
    if (error instanceof ApiError) {
      await writeOutcome(auth.user, {
        action: Action.EDIT,
        resource: Resource.ACCOUNTS,
        resourceId: id,
        verdict: "DENY",
        reason: `FAILED: ${error.message}`,
      });
      return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    }
    throw error;
  }
}
