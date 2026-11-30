// src/lib/rbac.ts
// Role-Based Access Control core: permissions matrix + check function.

import { Role, Action, Resource } from "@prisma/client";

/**
 * Permissions matrix.
 * Defines, for each (role, resource) pair, which actions are ALLOWED.
 * Everything not explicitly allowed is DENIED — least-privilege / default-deny.
 * This is the built-in baseline; runtime edits live in PermissionOverride.
 */
export type PermissionsMatrix = Record<Role, Partial<Record<Resource, Action[]>>>;

export const PERMISSIONS_MATRIX: PermissionsMatrix = {
  ADMIN: {
    STUDENTS: [Action.VIEW, Action.ADD, Action.EDIT, Action.DELETE],
    COURSES: [Action.VIEW, Action.ADD, Action.EDIT, Action.DELETE],
    PERMISSIONS: [Action.VIEW],
    AUDIT: [Action.VIEW],
    ACCOUNTS: [Action.VIEW, Action.ADD, Action.EDIT],
    PASSWORD_REQUESTS: [Action.VIEW, Action.EDIT],
    SETTINGS: [Action.VIEW, Action.EDIT],
  },
  FACULTY: {
    STUDENTS: [Action.VIEW, Action.ADD, Action.EDIT],
    COURSES: [Action.VIEW, Action.ADD, Action.EDIT],
    PASSWORD_REQUESTS: [Action.ADD],
    SETTINGS: [Action.VIEW, Action.EDIT],
  },
  STUDENT: {
    STUDENTS: [Action.VIEW],
    COURSES: [Action.VIEW],
    PASSWORD_REQUESTS: [Action.VIEW, Action.ADD],
    SETTINGS: [Action.VIEW, Action.EDIT],
  },
};

export function checkPermission(
  role: Role,
  action: Action,
  resource: Resource,
  matrix: PermissionsMatrix = PERMISSIONS_MATRIX,
): { allowed: boolean; reason: string } {
  const allowedActions = matrix[role]?.[resource] ?? [];
  if (allowedActions.includes(action)) {
    return {
      allowed: true,
      reason: `ALLOWED: role=${role} may ${action} on ${resource}`,
    };
  }
  return {
    allowed: false,
    reason: `DENIED: least-privilege — role=${role} lacks ${action} permission on ${resource}`,
  };
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrator",
  FACULTY: "Faculty",
  STUDENT: "Student",
};

export const ACTION_LABELS: Record<Action, string> = {
  VIEW: "View",
  ADD: "Add",
  EDIT: "Edit",
  DELETE: "Delete",
  LOGIN: "Login",
  LOGOUT: "Logout",
  CLICK: "Click",
};

export const RESOURCE_LABELS: Record<Resource, string> = {
  STUDENTS: "Student Records",
  COURSES: "Course Records",
  PERMISSIONS: "Permissions Matrix",
  AUDIT: "Audit Log",
  ACCOUNTS: "User Accounts",
  PASSWORD_REQUESTS: "Password Requests",
  SETTINGS: "Account Settings",
  SESSION: "Session",
};

export const ALL_ROLES: Role[] = [Role.ADMIN, Role.FACULTY, Role.STUDENT];
export const ALL_ACTIONS: Action[] = [
  Action.VIEW,
  Action.ADD,
  Action.EDIT,
  Action.DELETE,
];
export const ALL_RESOURCES: Resource[] = [
  Resource.STUDENTS,
  Resource.COURSES,
  Resource.PERMISSIONS,
  Resource.AUDIT,
  Resource.ACCOUNTS,
  Resource.PASSWORD_REQUESTS,
  Resource.SETTINGS,
];
