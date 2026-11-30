import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { writeAudit, writeOutcome } from "@/lib/audit";
import { accountView } from "@/lib/account-service";
import { Action, Resource } from "@prisma/client";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const auth = await authorize(Action.EDIT, Resource.ACCOUNTS);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const status = body.status;

  const fail = async (reason: string, statusCode = 400) => {
    await writeOutcome(auth.user, {
      action: Action.EDIT,
      resource: Resource.ACCOUNTS,
      resourceId: id,
      verdict: "DENY",
      reason: `FAILED: ${reason}`,
    });
    return NextResponse.json({ ok: false, error: reason }, { status: statusCode });
  };

  if (status !== "ACTIVE" && status !== "DEACTIVATED") {
    return fail("Status must be Active or Deactivated.");
  }

  const target = await db.user.findUnique({ where: { id } });
  if (!target) return fail("Account not found.", 404);

  if (status === "DEACTIVATED" && target.id === auth.user.id) {
    return fail("You cannot deactivate your own account.");
  }

  if (status === "DEACTIVATED" && target.role === "ADMIN" && target.status === "ACTIVE") {
    const activeAdministrators = await db.user.count({
      where: { role: "ADMIN", status: "ACTIVE" },
    });
    if (activeAdministrators <= 1) {
      return fail("The final active administrator cannot be deactivated.", 409);
    }
  }

  const account = await db.user.update({ where: { id }, data: { status } });
  await writeAudit({
    userId: auth.user.id,
    username: auth.user.username,
    role: auth.user.role,
    action: Action.EDIT,
    resource: Resource.ACCOUNTS,
    resourceId: account.id,
    verdict: "ALLOW",
    reason: `ACCOUNT STATUS CHANGED — username=${account.username} status=${target.status}→${account.status}`,
  });
  return NextResponse.json({ ok: true, account: accountView(account) });
}
