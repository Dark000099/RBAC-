// Shared types for the RBAC simulator UI.
import type {
  Role,
  Action,
  Resource,
  Verdict,
  AccountStatus,
  PasswordRequestStatus,
  PasswordRequestSource,
} from "@prisma/client";

export type {
  Role,
  Action,
  Resource,
  Verdict,
  AccountStatus,
  PasswordRequestStatus,
  PasswordRequestSource,
};

export interface User {
  id: string;
  username: string;
  name: string;
  role: Role;
  permissions: Partial<Record<Resource, Action[]>>;
  mustChangePassword: boolean;
}

export interface Account {
  id: string;
  username: string;
  name: string;
  role: Role;
  status: AccountStatus;
  mustChangePassword: boolean;
  createdAt: string;
}

export interface PasswordRequest {
  id: string;
  userId: string;
  username: string;
  name: string;
  role: Role;
  source: PasswordRequestSource;
  status: PasswordRequestStatus;
  requestedAt: string;
  resolvedAt: string | null;
  temporaryPasswordExpiresAt: string | null;
  reason: string | null;
}

export interface SettingsData {
  user: {
    id: string;
    username: string;
    name: string;
    role: Role;
    mustChangePassword: boolean;
  };
  requests: PasswordRequest[];
  temporaryPassword: string | null;
}

export interface Student {
  id: string;
  rollNo: string;
  name: string;
  course: string;
  year: number;
  grade: string;
  createdAt: string;
  updatedAt: string;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  instructor: string;
  credits: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  username: string;
  role: Role | null;
  action: Action;
  resource: Resource;
  resourceId: string | null;
  verdict: Verdict;
  reason: string;
}

/** Server-side filters for the audit log reader. */
export interface AuditFilters {
  q?: string;
  user?: string;
  action?: string;
  resource?: string;
  verdict?: string;
  offset?: number;
}

export interface PermissionCell {
  role: Role;
  resource: Resource;
  action: Action;
  allowed: boolean;
}

export interface ModifiedPermission {
  role: Role;
  resource: Resource;
  action: Action;
}

export interface PermissionMatrix {
  roles: Role[];
  resources: Resource[];
  actions: Action[];
  cells: PermissionCell[];
  labels: {
    roles: Record<Role, string>;
    resources: Record<Resource, string>;
    actions: Record<Action, string>;
  };
  canEdit: boolean;
  modified: ModifiedPermission[];
}

export const ROLE_COLORS: Record<Role, string> = {
  ADMIN: "bg-red-500/15 text-red-400 border-red-500/30",
  FACULTY: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  STUDENT: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
};

export const VERDICT_STYLES: Record<Verdict, string> = {
  ALLOW: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  DENY: "bg-red-500/15 text-red-400 border-red-500/30",
};

/** Click events get their own colour so the UI trail stands apart. */
export const ACTION_STYLES: Record<Action, string> = {
  VIEW: "bg-muted text-muted-foreground border-border",
  ADD: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  EDIT: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  DELETE: "bg-red-500/15 text-red-400 border-red-500/30",
  LOGIN: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  LOGOUT: "bg-violet-500/15 text-violet-400 border-violet-500/30",
  CLICK: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
};

export const AUDIT_RESOURCES: { value: Resource; label: string }[] = [
  { value: "STUDENTS", label: "Student Records" },
  { value: "COURSES", label: "Course Records" },
  { value: "PERMISSIONS", label: "Permissions Matrix" },
  { value: "AUDIT", label: "Audit Log" },
  { value: "ACCOUNTS", label: "User Accounts" },
  { value: "PASSWORD_REQUESTS", label: "Password Requests" },
  { value: "SETTINGS", label: "Account Settings" },
  { value: "SESSION", label: "Session" },
];
