import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { expireStaleRequests, requestView } from "@/lib/account-service";
import { decryptTemporaryPassword } from "@/lib/temporary-passwords";
import { Action, Resource } from "@prisma/client";

const requestInclude = {
  user: { select: { id: true, username: true, name: true, role: true } },
} as const;

export async function GET() {
  const auth = await authorize(Action.VIEW, Resource.SETTINGS);
  if (!auth.ok) return auth.response;

  await expireStaleRequests(auth.user.id);
  const requests = await db.passwordRequest.findMany({
    where: { userId: auth.user.id },
    orderBy: { requestedAt: "desc" },
    include: requestInclude,
  });
  const activeRequest = requests.find(
    (request) =>
      request.status === "TEMP_PASSWORD_ISSUED" &&
      request.temporaryPasswordExpiresAt &&
      request.temporaryPasswordExpiresAt > new Date(),
  );

  let temporaryPassword: string | null = null;
  if (activeRequest?.temporaryPasswordCiphertext) {
    try {
      temporaryPassword = decryptTemporaryPassword(activeRequest.temporaryPasswordCiphertext);
    } catch {
      temporaryPassword = null;
    }
  }

  return NextResponse.json({
    ok: true,
    user: {
      id: auth.user.id,
      username: auth.user.username,
      name: auth.user.name,
      role: auth.user.role,
      mustChangePassword: auth.user.mustChangePassword,
    },
    requests: requests.map(requestView),
    temporaryPassword,
  });
}
