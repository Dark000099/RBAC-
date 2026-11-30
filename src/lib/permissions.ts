// src/lib/permissions.ts
// Effective policy = built-in baseline (PERMISSIONS_MATRIX) + runtime overrides
// stored in SQLite. Only cells that differ from the baseline are persisted.

import { db } from "@/lib/db";
import type { Action, Resource, Role } from "@prisma/client";
import { PERMISSIONS_MATRIX, type PermissionsMatrix } from "@/lib/rbac";

export async function getOverrides() {
  return db.permissionOverride.findMany();
}

/** Baseline merged with every stored override. */
export async function getEffectiveMatrix(): Promise<PermissionsMatrix> {
  const overrides = await getOverrides();
  const matrix = structuredClone(PERMISSIONS_MATRIX);
  for (const override of overrides) {
    const current = matrix[override.role]?.[override.resource] ?? [];
    const next = override.allowed
      ? Array.from(new Set([...current, override.action]))
      : current.filter((action) => action !== override.action);
    matrix[override.role] = {
      ...(matrix[override.role] ?? {}),
      [override.resource]: next,
    };
  }
  return matrix;
}

export function baselineAllows(
  role: Role,
  resource: Resource,
  action: Action,
): boolean {
  return PERMISSIONS_MATRIX[role]?.[resource]?.includes(action) ?? false;
}

/** Persists a cell, or drops the override when it matches the baseline again. */
export async function setPermission(
  role: Role,
  resource: Resource,
  action: Action,
  allowed: boolean,
): Promise<void> {
  if (allowed === baselineAllows(role, resource, action)) {
    await db.permissionOverride.deleteMany({ where: { role, resource, action } });
    return;
  }
  await db.permissionOverride.upsert({
    where: { role_resource_action: { role, resource, action } },
    create: { role, resource, action, allowed },
    update: { allowed },
  });
}
