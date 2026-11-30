// Thin fetch helpers for the RBAC API.
// Every helper returns { ok, data, error } and surfaces the structured
// reason when a request is denied by RBAC.

import type {
  User,
  Student,
  Course,
  AuditEntry,
  AuditFilters,
  PermissionMatrix,
  Account,
  PasswordRequest,
  SettingsData,
} from "./types";

async function json<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

export async function login(username: string, password: string): Promise<{ ok: boolean; user?: User; error?: string }> {
  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await json<{ ok: boolean; user?: User; error?: string }>(res);
    return data;
  } catch {
    return {
      ok: false,
      error: "Unable to reach the server. Check that the app is running and try again.",
    };
  }
}

export async function logout(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST" });
}

export async function listStudents(): Promise<{ ok: boolean; students?: Student[]; error?: string }> {
  const res = await fetch("/api/students", { cache: "no-store" });
  return json(res);
}

export async function createStudent(payload: Partial<Student>): Promise<{ ok: boolean; student?: Student; error?: string }> {
  const res = await fetch("/api/students", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return json(res);
}

export async function updateStudent(id: string, payload: Partial<Student>): Promise<{ ok: boolean; student?: Student; error?: string }> {
  const res = await fetch(`/api/students/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return json(res);
}

export async function deleteStudent(id: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(`/api/students/${id}`, { method: "DELETE" });
  return json(res);
}

export async function listCourses(): Promise<{ ok: boolean; courses?: Course[]; error?: string }> {
  const res = await fetch("/api/courses", { cache: "no-store" });
  return json(res);
}

export async function createCourse(payload: Partial<Course>): Promise<{ ok: boolean; course?: Course; error?: string }> {
  const res = await fetch("/api/courses", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return json(res);
}

export async function updateCourse(id: string, payload: Partial<Course>): Promise<{ ok: boolean; course?: Course; error?: string }> {
  const res = await fetch(`/api/courses/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return json(res);
}

export async function deleteCourse(id: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(`/api/courses/${id}`, { method: "DELETE" });
  return json(res);
}

export async function fetchAuditLog(limit = 100, filters: AuditFilters = {}): Promise<{ ok: boolean; logs?: AuditEntry[]; total?: number; allow?: number; deny?: number; error?: string }> {
  const params = new URLSearchParams({ limit: String(limit) });
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === "" || value === "ALL") continue;
    params.set(key, String(value));
  }
  const res = await fetch(`/api/audit?${params.toString()}`, { cache: "no-store" });
  return json(res);
}

export async function fetchPermissions(): Promise<PermissionMatrix | null> {
  const res = await fetch("/api/permissions", { cache: "no-store" });
  if (!res.ok) return null;
  return json<PermissionMatrix>(res);
}

export async function updatePermission(payload: {
  role: string;
  resource: string;
  action: string;
  allowed: boolean;
}) {
  return request<PermissionMatrix>("/api/permissions", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

async function request<T>(
  path: string,
  init?: RequestInit,
): Promise<{ ok: boolean; data?: T; error?: string; status: number }> {
  try {
    const response = await fetch(path, {
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
    const data = await response.json() as T & { ok?: boolean; error?: string };
    return {
      ok: response.ok && data.ok !== false,
      data,
      error: response.ok ? undefined : data.error,
      status: response.status,
    };
  } catch {
    return {
      ok: false,
      error: "Unable to reach the server. Check that the app is running and try again.",
      status: 0,
    };
  }
}

export async function listAccounts() {
  return request<{ accounts: Account[] }>("/api/accounts", { cache: "no-store" });
}

export async function createAccount(payload: {
  username: string;
  name: string;
  role: string;
  password: string;
}) {
  return request<{ account: Account }>("/api/accounts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function setAccountStatus(id: string, status: "ACTIVE" | "DEACTIVATED") {
  return request<{ account: Account }>(`/api/accounts/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function resetAccountPassword(
  id: string,
  temporaryPassword: string,
  confirmTemporaryPassword: string,
) {
  return request<{ reset: true }>(`/api/accounts/${id}/reset-password`, {
    method: "POST",
    body: JSON.stringify({ temporaryPassword, confirmTemporaryPassword }),
  });
}

export async function listPasswordRequests() {
  return request<{ requests: PasswordRequest[] }>("/api/password-requests", {
    cache: "no-store",
  });
}

export async function createPasswordRequest() {
  return request<{ request: PasswordRequest }>("/api/password-requests", {
    method: "POST",
  });
}

export async function generateTemporaryPassword(
  id: string,
  temporaryPassword: string,
  confirmTemporaryPassword: string,
) {
  return request<{ request: PasswordRequest }>(
    `/api/password-requests/${id}/generate-password`,
    {
      method: "POST",
      body: JSON.stringify({ temporaryPassword, confirmTemporaryPassword }),
    },
  );
}

export async function rejectPasswordRequest(id: string) {
  return request<{ request: PasswordRequest }>(
    `/api/password-requests/${id}/reject`,
    { method: "POST" },
  );
}

export async function fetchSettings() {
  return request<SettingsData>("/api/settings", { cache: "no-store" });
}

export async function changePassword(payload: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}) {
  return request<{ ok: true }>("/api/settings/password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

