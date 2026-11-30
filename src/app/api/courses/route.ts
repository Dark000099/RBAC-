// /api/courses — list (VIEW) and create (ADD).
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { writeOutcome } from "@/lib/audit";
import { Action, Resource } from "@prisma/client";

export async function GET() {
  const auth = await authorize(Action.VIEW, Resource.COURSES);
  if (!auth.ok) return auth.response;
  const courses = await db.course.findMany({ orderBy: { code: "asc" } });
  return NextResponse.json({ ok: true, courses });
}

export async function POST(req: NextRequest) {
  const auth = await authorize(Action.ADD, Resource.COURSES);
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => ({}));
  const { code, title, instructor, credits } = body as Record<string, unknown>;
  if (!code || !title || !instructor) {
    await writeOutcome(auth.user, {
      action: Action.ADD,
      resource: Resource.COURSES,
      verdict: "DENY",
      reason: "FAILED: code, title and instructor are required.",
    });
    return NextResponse.json(
      { ok: false, error: "code, title and instructor are required." },
      { status: 400 }
    );
  }
  try {
    const course = await db.course.create({
      data: {
        code: String(code),
        title: String(title),
        instructor: String(instructor),
        credits: Number(credits) || 3,
      },
    });
    await writeOutcome(auth.user, {
      action: Action.ADD,
      resource: Resource.COURSES,
      resourceId: course.id,
      reason: `CREATED course ${course.code}`,
    });
    return NextResponse.json({ ok: true, course });
  } catch (e) {
    await writeOutcome(auth.user, {
      action: Action.ADD,
      resource: Resource.COURSES,
      verdict: "DENY",
      reason: `FAILED: ${(e as Error).message}`,
    });
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
