// src/lib/audit.ts
// Audit log writer — authentication events and authorization verdicts are recorded.

import { db } from "@/lib/db";
import type { Role, Action, Resource, Verdict } from "@prisma/client";

export async function writeAudit({
  userId,
  username,
  role,
  action,
  resource,
  resourceId,
  verdict,
  reason,
}: {
  userId: string | null;
  username: string;
  role: Role | null;
  action: Action;
  resource: Resource;
  resourceId?: string | null;
  verdict: Verdict;
  reason: string;
}) {
  try {
    await db.auditLog.create({
      data: {
        userId,
        username,
        role,
        action,
        resource,
        resourceId: resourceId ?? null,
        verdict,
        reason,
      },
    });
  } catch (e) {
    // Audit logging must never break the request.
    console.error("[audit] write failed:", e);
  }
}

export async function writeUnauthenticatedAudit(
  action: Action,
  resource: Resource
) {
  await writeAudit({
    userId: null,
    username: "(anonymous)",
    role: null,
    action,
    resource,
    verdict: "DENY",
    reason: "DENIED: not authenticated",
  });
}

/** Audit row for an operation outcome (success or failure) on top of the decision row. */
export async function writeOutcome(
  user: { id: string; username: string; role: Role },
  event: {
    action: Action;
    resource: Resource;
    resourceId?: string | null;
    reason: string;
    verdict?: Verdict;
  },
) {
  await writeAudit({
    userId: user.id,
    username: user.username,
    role: user.role,
    action: event.action,
    resource: event.resource,
    resourceId: event.resourceId ?? null,
    verdict: event.verdict ?? "ALLOW",
    reason: event.reason,
  });
}

/** "grade A→A+, year 1→2" for the fields that actually changed. */
export function describeChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(after)) {
    if (key === "id" || key === "createdAt" || key === "updatedAt") continue;
    const previous = before[key];
    if (previous !== undefined && String(previous) !== String(value)) {
      parts.push(`${key} ${previous}→${value}`);
    }
  }
  return parts.join(", ");
}
