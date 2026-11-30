// /api/auth/login — authenticates a user and starts a session.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { setCurrentUser } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { Action, Resource, Verdict } from "@prisma/client";
import { getEffectiveMatrix } from "@/lib/permissions";
import { hashPassword, normalizeUsername, verifyPassword } from "@/lib/passwords";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { username, password } = (body && typeof body === "object" ? body : {}) as {
    username?: string;
    password?: string;
  };

  if (typeof username !== "string" || typeof password !== "string" || !username || !password) {
    await writeAudit({
      userId: null,
      username: typeof username === "string" && username ? username : "(unknown)",
      role: null,
      action: Action.LOGIN,
      resource: Resource.SESSION,
      verdict: Verdict.DENY,
      reason: "AUTHENTICATION FAILED — username and password required",
    });
    return NextResponse.json(
      { ok: false, error: "Username and password are required." },
      { status: 400 }
    );
  }

  const normalizedUsername = normalizeUsername(username);
  const user = await db.user.findUnique({ where: { username: normalizedUsername } });

  if (user?.status === "DEACTIVATED") {
    await writeAudit({
      userId: user.id,
      username: user.username,
      role: user.role,
      action: Action.LOGIN,
      resource: Resource.SESSION,
      verdict: Verdict.DENY,
      reason: "AUTHENTICATION FAILED — account deactivated",
    });
    return NextResponse.json(
      { ok: false, error: "Invalid username or password." },
      { status: 401 }
    );
  }

  const currentPassword = user
    ? await verifyPassword(password, user.passwordHash)
    : { valid: false, needsRehash: false };
  const temporaryRequest = user
    ? await db.passwordRequest.findFirst({
        where: {
          userId: user.id,
          status: "TEMP_PASSWORD_ISSUED",
          activeKey: user.id,
          temporaryPasswordExpiresAt: { gt: new Date() },
        },
      })
    : null;
  const temporaryPassword = temporaryRequest?.temporaryPasswordHash
    ? await verifyPassword(password, temporaryRequest.temporaryPasswordHash)
    : { valid: false, needsRehash: false };

  if (!user || (!currentPassword.valid && !temporaryPassword.valid)) {
    await writeAudit({
      userId: user?.id ?? null,
      username: normalizedUsername || "(unknown)",
      role: user?.role ?? null,
      action: Action.LOGIN,
      resource: Resource.SESSION,
      verdict: Verdict.DENY,
      reason: "AUTHENTICATION FAILED — invalid username or password",
    });
    return NextResponse.json(
      { ok: false, error: "Invalid username or password." },
      { status: 401 }
    );
  }

  if (currentPassword.needsRehash) {
    await db.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(password) },
    });
  }

  await setCurrentUser(user);
  await writeAudit({
    userId: user.id,
    username: user.username,
    role: user.role,
    action: Action.LOGIN,
    resource: Resource.SESSION,
    verdict: Verdict.ALLOW,
    reason: `AUTHENTICATION SUCCESS — ${user.name} logged in`,
  });

  return NextResponse.json({
    ok: true,
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      permissions: (await getEffectiveMatrix())[user.role],
      mustChangePassword: user.mustChangePassword || temporaryPassword.valid,
    },
  });
}
