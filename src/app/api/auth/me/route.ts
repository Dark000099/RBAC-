// /api/auth/me — returns the currently logged-in user.
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { getEffectiveMatrix } from "@/lib/permissions";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, user: null }, { status: 200 });
  }
  return NextResponse.json({
    ok: true,
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      permissions: (await getEffectiveMatrix())[user.role],
      mustChangePassword: user.mustChangePassword,
    },
  });
}
