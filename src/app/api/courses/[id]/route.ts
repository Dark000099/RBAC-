// /api/courses/[id] — view, edit, delete a single course record.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { describeChanges, writeOutcome } from "@/lib/audit";
import { Action, Resource } from "@prisma/client";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  const auth = await authorize(Action.VIEW, Resource.COURSES);
  if (!auth.ok) return auth.response;
  const { id } = await ctx.params;
  const course = await db.course.findUnique({ where: { id } });
  if (!course) {
    await writeOutcome(auth.user, {
      action: Action.VIEW,
      resource: Resource.COURSES,
      resourceId: id,
      verdict: "DENY",
      reason: `FAILED: course ${id} not found`,
    });
    return NextResponse.json({ ok: false, error: "Course not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, course });
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  const auth = await authorize(Action.EDIT, Resource.COURSES);
  if (!auth.ok) return auth.response;
  const { id } = await ctx.params;
  const before = await db.course.findUnique({ where: { id } });
  if (!before) {
    await writeOutcome(auth.user, {
      action: Action.EDIT,
      resource: Resource.COURSES,
      resourceId: id,
      verdict: "DENY",
      reason: `FAILED: course ${id} not found`,
    });
    return NextResponse.json({ ok: false, error: "Course not found." }, { status: 404 });
  }
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  for (const key of ["code", "title", "instructor"]) {
    if (typeof body[key] === "string") data[key] = body[key];
  }
  if (typeof body.credits === "number") data.credits = body.credits;
  try {
    const course = await db.course.update({ where: { id }, data });
    const changes = describeChanges(before, course);
    await writeOutcome(auth.user, {
      action: Action.EDIT,
      resource: Resource.COURSES,
      resourceId: course.id,
      reason: `UPDATED course ${course.code}${changes ? ` · ${changes}` : ""}`,
    });
    return NextResponse.json({ ok: true, course });
  } catch (e) {
    await writeOutcome(auth.user, {
      action: Action.EDIT,
      resource: Resource.COURSES,
      resourceId: id,
      verdict: "DENY",
      reason: `FAILED: ${(e as Error).message}`,
    });
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const auth = await authorize(Action.DELETE, Resource.COURSES);
  if (!auth.ok) return auth.response;
  const { id } = await ctx.params;
  const course = await db.course.findUnique({ where: { id } });
  if (!course) {
    await writeOutcome(auth.user, {
      action: Action.DELETE,
      resource: Resource.COURSES,
      resourceId: id,
      verdict: "DENY",
      reason: `FAILED: course ${id} not found`,
    });
    return NextResponse.json({ ok: false, error: "Course not found." }, { status: 404 });
  }
  try {
    await db.course.delete({ where: { id } });
    await writeOutcome(auth.user, {
      action: Action.DELETE,
      resource: Resource.COURSES,
      resourceId: course.id,
      reason: `DELETED course ${course.code}`,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    await writeOutcome(auth.user, {
      action: Action.DELETE,
      resource: Resource.COURSES,
      resourceId: id,
      verdict: "DENY",
      reason: `FAILED: ${(e as Error).message}`,
    });
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
