import { NextResponse } from "next/server";
import type { Action, Resource, User } from "@prisma/client";
import { getCurrentUser } from "@/lib/session";
import { writeAudit, writeUnauthenticatedAudit } from "@/lib/audit";
import { checkPermission } from "@/lib/rbac";
import { getEffectiveMatrix } from "@/lib/permissions";

export type AuthorizationResult =
  | { ok: true; user: User; decision: { allowed: true; reason: string } }
  | { ok: false; response: NextResponse };

export async function authorize(
  action: Action,
  resource: Resource,
): Promise<AuthorizationResult> {
  const user = await getCurrentUser();
  if (!user) {
    await writeUnauthenticatedAudit(action, resource);
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Not authenticated." },
        { status: 401 },
      ),
    };
  }

  if (
    user.mustChangePassword &&
    !(
      resource === "SETTINGS" &&
      (action === "VIEW" || action === "EDIT")
    )
  ) {
    const reason = "DENIED: password change required before accessing protected resources";
    await writeAudit({
      userId: user.id,
      username: user.username,
      role: user.role,
      action,
      resource,
      verdict: "DENY",
      reason,
    });
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          code: "PASSWORD_CHANGE_REQUIRED",
          error: "Change your temporary password before continuing.",
        },
        { status: 403 },
      ),
    };
  }

  const decision = checkPermission(user.role, action, resource, await getEffectiveMatrix());
  await writeAudit({
    userId: user.id,
    username: user.username,
    role: user.role,
    action,
    resource,
    verdict: decision.allowed ? "ALLOW" : "DENY",
    reason: decision.reason,
  });

  if (!decision.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: decision.reason },
        { status: 403 },
      ),
    };
  }

  return { ok: true, user, decision: { allowed: true, reason: decision.reason } };
}
