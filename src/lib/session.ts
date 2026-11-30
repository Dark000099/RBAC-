// src/lib/session.ts
// Simple cookie-based session helper for the RBAC simulator.
// NOTE: This is a teaching simulator. In a production system you would use
// signed/encrypted session tokens (NextAuth, JWT, etc.), not a plaintext
// user id in a cookie.

import { cookies } from "next/headers";
import { db } from "@/lib/db";
import type { User, Role } from "@prisma/client";

export const SESSION_COOKIE = "rbac_session_uid";

/**
 * Returns the currently logged-in user, or null if not authenticated.
 * Demonstrates the AUTHENTICATION step (who is the user?).
 */
export async function getCurrentUser(): Promise<User | null> {
  const store = await cookies();
  const uid = store.get(SESSION_COOKIE)?.value;
  if (!uid) return null;
  try {
    const user = await db.user.findUnique({ where: { id: uid } });
    return user?.status === "ACTIVE" ? user : null;
  } catch {
    return null;
  }
}

/**
 * Require a logged-in user; returns the user or throws a 401-shaped error.
 * Used by API routes that need authentication but not a specific permission.
 */
export async function requireUser(): Promise<User> {
  const u = await getCurrentUser();
  if (!u) {
    throw new Error("UNAUTHENTICATED");
  }
  return u;
}

export async function setCurrentUser(user: User) {
  const store = await cookies();
  store.set(SESSION_COOKIE, user.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8, // 8 hours
  });
}

export async function clearSession() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export type { User, Role };
