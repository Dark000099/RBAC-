// /api/permissions — the permissions matrix for visualization and admin editing.
import { NextResponse } from "next/server";
import {
  ALL_ROLES,
  ALL_ACTIONS,
  ALL_RESOURCES,
  ROLE_LABELS,
  ACTION_LABELS,
  RESOURCE_LABELS,
} from "@/lib/rbac";
import { Action, Resource } from "@prisma/client";
import { authorize } from "@/lib/auth";
import { getCurrentUser } from "@/lib/session";
import { writeAudit, writeUnauthenticatedAudit } from "@/lib/audit";
import { getEffectiveMatrix, getOverrides, setPermission } from "@/lib/permissions";

async function matrixPayload(canEdit: boolean) {
  const matrix = await getEffectiveMatrix();
  const cells: Array<{
    role: (typeof ALL_ROLES)[number];
    resource: (typeof ALL_RESOURCES)[number];
    action: (typeof ALL_ACTIONS)[number];
    allowed: boolean;
  }> = [];
  for (const role of ALL_ROLES) {
    for (const resource of ALL_RESOURCES) {
      for (const action of ALL_ACTIONS) {
        cells.push({
          role,
          resource,
          action,
          allowed: matrix[role]?.[resource]?.includes(action) ?? false,
        });
      }
    }
  }
  const overrides = await getOverrides();
  return {
    ok: true,
    roles: ALL_ROLES,
    resources: ALL_RESOURCES,
    actions: ALL_ACTIONS,
    cells,
    labels: {
      roles: ROLE_LABELS,
      resources: RESOURCE_LABELS,
      actions: ACTION_LABELS,
    },
    canEdit,
    modified: overrides.map(({ role, resource, action }) => ({ role, resource, action })),
  };
}

export async function GET() {
  const auth = await authorize(Action.VIEW, Resource.PERMISSIONS);
  if (!auth.ok) return auth.response;

  return NextResponse.json(await matrixPayload(auth.user.role === "ADMIN"));
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    await writeUnauthenticatedAudit(Action.EDIT, Resource.PERMISSIONS);
    return NextResponse.json({ ok: false, error: "Not authenticated." }, { status: 401 });
  }

  const deny = async (reason: string, status: number, code?: string) => {
    await writeAudit({
      userId: user.id,
      username: user.username,
      role: user.role,
      action: Action.EDIT,
      resource: Resource.PERMISSIONS,
      verdict: "DENY",
      reason,
    });
    return NextResponse.json({ ok: false, error: reason, ...(code ? { code } : {}) }, { status });
  };

  if (user.mustChangePassword) {
    return deny(
      "FAILED: password change required before editing the permissions matrix",
      403,
      "PASSWORD_CHANGE_REQUIRED",
    );
  }
  if (user.role !== "ADMIN") {
    return deny("FAILED: only administrators may edit the permissions matrix", 403);
  }

  const body = await request.json().catch(() => null);
  const role = body?.role;
  const resource = body?.resource;
  const action = body?.action;
  const allowed = body?.allowed;
  if (
    !ALL_ROLES.includes(role) ||
    !ALL_RESOURCES.includes(resource) ||
    !ALL_ACTIONS.includes(action) ||
    typeof allowed !== "boolean"
  ) {
    return deny("FAILED: invalid permission cell", 400);
  }
  if (role === "ADMIN" && resource === "PERMISSIONS" && action === "VIEW" && !allowed) {
    return deny("FAILED: administrators must keep VIEW on the permissions matrix", 400);
  }

  const wasAllowed =
    (await getEffectiveMatrix())[role]?.[resource]?.includes(action) ?? false;
  await setPermission(role, resource, action, allowed);
  await writeAudit({
    userId: user.id,
    username: user.username,
    role: user.role,
    action: Action.EDIT,
    resource: Resource.PERMISSIONS,
    verdict: "ALLOW",
    reason: `POLICY EDIT — ${role} ${action} on ${resource}: ${wasAllowed ? "ALLOW" : "DENY"} → ${allowed ? "ALLOW" : "DENY"}`,
  });

  return NextResponse.json(await matrixPayload(true));
}
