import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { writeAudit, writeOutcome } from "@/lib/audit";
import { accountView } from "@/lib/account-service";
import { hashPassword, normalizeUsername, validatePassword, validateUsername } from "@/lib/passwords";
import { Action, Resource } from "@prisma/client";

export async function GET() {
  const auth = await authorize(Action.VIEW, Resource.ACCOUNTS);
  if (!auth.ok) return auth.response;

  const accounts = await db.user.findMany({ orderBy: { createdAt: "asc" } });
  return NextResponse.json({ ok: true, accounts: accounts.map(accountView) });
}

export async function POST(req: NextRequest) {
  const auth = await authorize(Action.ADD, Resource.ACCOUNTS);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => ({}));
  const username = typeof body.username === "string" ? normalizeUsername(body.username) : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const role = typeof body.role === "string" ? body.role : "";
  const password = typeof body.password === "string" ? body.password : "";

  const fail = async (reason: string, status = 400) => {
    await writeOutcome(auth.user, {
      action: Action.ADD,
      resource: Resource.ACCOUNTS,
      verdict: "DENY",
      reason: `FAILED: ${reason}`,
    });
    return NextResponse.json({ ok: false, error: reason }, { status });
  };

  const usernameError = validateUsername(username);
  if (usernameError) return fail(usernameError);
  if (name.length < 2 || name.length > 80) {
    return fail("Display name must be 2-80 characters.");
  }
  if (!["ADMIN", "FACULTY", "STUDENT"].includes(role)) {
    return fail("Role must be Admin, Faculty, or Student.");
  }
  const passwordError = validatePassword(password);
  if (passwordError) return fail(passwordError);

  try {
    const account = await db.user.create({
      data: {
        username,
        name,
        role: role as "ADMIN" | "FACULTY" | "STUDENT",
        passwordHash: await hashPassword(password),
        status: "ACTIVE",
        mustChangePassword: true,
      },
    });
    await writeAudit({
      userId: auth.user.id,
      username: auth.user.username,
      role: auth.user.role,
      action: Action.ADD,
      resource: Resource.ACCOUNTS,
      resourceId: account.id,
      verdict: "ALLOW",
      reason: `ACCOUNT CREATED — username=${account.username} role=${account.role}`,
    });
    return NextResponse.json({ ok: true, account: accountView(account) });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      await writeOutcome(auth.user, {
        action: Action.ADD,
        resource: Resource.ACCOUNTS,
        verdict: "DENY",
        reason: "FAILED: Username already exists.",
      });
      return NextResponse.json({ ok: false, error: "Username already exists." }, { status: 409 });
    }
    throw error;
  }
}
