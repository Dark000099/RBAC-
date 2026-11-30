// /api/students/[id] — view, edit, delete a single student record.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { describeChanges, writeOutcome } from "@/lib/audit";
import { Action, Resource } from "@prisma/client";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  const auth = await authorize(Action.VIEW, Resource.STUDENTS);
  if (!auth.ok) return auth.response;
  const { id } = await ctx.params;
  const student = await db.student.findUnique({ where: { id } });
  if (!student) {
    await writeOutcome(auth.user, {
      action: Action.VIEW,
      resource: Resource.STUDENTS,
      resourceId: id,
      verdict: "DENY",
      reason: `FAILED: student ${id} not found`,
    });
    return NextResponse.json({ ok: false, error: "Student not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, student });
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  const auth = await authorize(Action.EDIT, Resource.STUDENTS);
  if (!auth.ok) return auth.response;
  const { id } = await ctx.params;
  const before = await db.student.findUnique({ where: { id } });
  if (!before) {
    await writeOutcome(auth.user, {
      action: Action.EDIT,
      resource: Resource.STUDENTS,
      resourceId: id,
      verdict: "DENY",
      reason: `FAILED: student ${id} not found`,
    });
    return NextResponse.json({ ok: false, error: "Student not found." }, { status: 404 });
  }
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  for (const key of ["rollNo", "name", "course", "grade"]) {
    if (typeof body[key] === "string") data[key] = body[key];
  }
  if (typeof body.year === "number") data.year = body.year;
  try {
    const student = await db.student.update({ where: { id }, data });
    const changes = describeChanges(before, student);
    await writeOutcome(auth.user, {
      action: Action.EDIT,
      resource: Resource.STUDENTS,
      resourceId: student.id,
      reason: `UPDATED student ${student.rollNo}${changes ? ` · ${changes}` : ""}`,
    });
    return NextResponse.json({ ok: true, student });
  } catch (e) {
    await writeOutcome(auth.user, {
      action: Action.EDIT,
      resource: Resource.STUDENTS,
      resourceId: id,
      verdict: "DENY",
      reason: `FAILED: ${(e as Error).message}`,
    });
    return NextResponse.json(
      { ok: false, error: (e as Error).message },
      { status: 400 }
    );
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const auth = await authorize(Action.DELETE, Resource.STUDENTS);
  if (!auth.ok) return auth.response;
  const { id } = await ctx.params;
  const student = await db.student.findUnique({ where: { id } });
  if (!student) {
    await writeOutcome(auth.user, {
      action: Action.DELETE,
      resource: Resource.STUDENTS,
      resourceId: id,
      verdict: "DENY",
      reason: `FAILED: student ${id} not found`,
    });
    return NextResponse.json({ ok: false, error: "Student not found." }, { status: 404 });
  }
  try {
    await db.student.delete({ where: { id } });
    await writeOutcome(auth.user, {
      action: Action.DELETE,
      resource: Resource.STUDENTS,
      resourceId: student.id,
      reason: `DELETED student ${student.rollNo}`,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    await writeOutcome(auth.user, {
      action: Action.DELETE,
      resource: Resource.STUDENTS,
      resourceId: id,
      verdict: "DENY",
      reason: `FAILED: ${(e as Error).message}`,
    });
    return NextResponse.json(
      { ok: false, error: (e as Error).message },
      { status: 400 }
    );
  }
}
