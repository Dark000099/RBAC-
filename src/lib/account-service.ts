import { Prisma, type PasswordRequest, type PasswordRequestSource, type User } from "@prisma/client";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/passwords";
import { encryptTemporaryPassword } from "@/lib/temporary-passwords";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type RequestWithUser = PasswordRequest & {
  user: Pick<User, "id" | "username" | "name" | "role">;
};

export function accountView(user: User) {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    status: user.status,
    mustChangePassword: user.mustChangePassword,
    createdAt: user.createdAt.toISOString(),
  };
}

export function requestView(request: RequestWithUser) {
  return {
    id: request.id,
    userId: request.userId,
    username: request.user.username,
    name: request.user.name,
    role: request.user.role,
    source: request.source,
    status: request.status,
    requestedAt: request.requestedAt.toISOString(),
    resolvedAt: request.resolvedAt?.toISOString() ?? null,
    temporaryPasswordExpiresAt: request.temporaryPasswordExpiresAt?.toISOString() ?? null,
    reason: request.reason,
  };
}

export async function expireStaleRequests(userId?: string) {
  await db.passwordRequest.updateMany({
    where: {
      status: "TEMP_PASSWORD_ISSUED",
      temporaryPasswordExpiresAt: { lte: new Date() },
      ...(userId ? { userId } : {}),
    },
    data: {
      status: "EXPIRED",
      activeKey: null,
      temporaryPasswordHash: null,
      temporaryPasswordCiphertext: null,
      resolvedAt: new Date(),
      reason: "Temporary password expired",
    },
  });
}

export async function createPendingRequest(
  userId: string,
  source: PasswordRequestSource,
): Promise<RequestWithUser> {
  await expireStaleRequests(userId);
  try {
    return await db.passwordRequest.create({
      data: {
        userId,
        source,
        status: "PENDING",
        activeKey: userId,
      },
      include: { user: { select: { id: true, username: true, name: true, role: true } } },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ApiError("An active password request already exists.", 409);
    }
    throw error;
  }
}

export async function issuePendingRequest(
  requestId: string,
  actorId: string,
  temporaryPassword: string,
): Promise<RequestWithUser> {
  return db.$transaction(async (tx) => {
    const request = await tx.passwordRequest.findUnique({ where: { id: requestId } });
    if (!request) throw new ApiError("Password request not found.", 404);
    if (request.status !== "PENDING") {
      throw new ApiError("Only pending requests can receive a temporary password.", 409);
    }

    const temporaryPasswordHash = await hashPassword(temporaryPassword);
    const temporaryPasswordExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const updated = await tx.passwordRequest.update({
      where: { id: request.id },
      data: {
        status: "TEMP_PASSWORD_ISSUED",
        temporaryPasswordHash,
        temporaryPasswordCiphertext: encryptTemporaryPassword(temporaryPassword),
        temporaryPasswordExpiresAt,
        resolvedById: actorId,
      },
      include: { user: { select: { id: true, username: true, name: true, role: true } } },
    });
    await tx.user.update({
      where: { id: request.userId },
      data: { mustChangePassword: true },
    });
    return updated;
  });
}

export async function issueDirectReset(
  targetUserId: string,
  actorId: string,
  temporaryPassword: string,
): Promise<RequestWithUser> {
  await expireStaleRequests(targetUserId);
  return db.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: targetUserId } });
    if (!target) throw new ApiError("Account not found.", 404);

    const active = await tx.passwordRequest.findFirst({
      where: {
        userId: targetUserId,
        status: { in: ["PENDING", "TEMP_PASSWORD_ISSUED"] },
      },
    });
    if (active) {
      throw new ApiError("This account already has an active password request.", 409);
    }

    const temporaryPasswordHash = await hashPassword(temporaryPassword);
    const temporaryPasswordExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const request = await tx.passwordRequest.create({
      data: {
        userId: targetUserId,
        source: "ADMIN",
        status: "TEMP_PASSWORD_ISSUED",
        activeKey: targetUserId,
        temporaryPasswordHash,
        temporaryPasswordCiphertext: encryptTemporaryPassword(temporaryPassword),
        temporaryPasswordExpiresAt,
        resolvedById: actorId,
      },
      include: { user: { select: { id: true, username: true, name: true, role: true } } },
    });
    await tx.user.update({
      where: { id: targetUserId },
      data: { mustChangePassword: true },
    });
    return request;
  });
}

export async function completePasswordChange(
  userId: string,
  newPasswordHash: string,
): Promise<void> {
  await db.$transaction([
    db.user.update({
      where: { id: userId },
      data: { passwordHash: newPasswordHash, mustChangePassword: false },
    }),
    db.passwordRequest.updateMany({
      where: {
        userId,
        status: { in: ["PENDING", "TEMP_PASSWORD_ISSUED"] },
      },
      data: {
        status: "COMPLETED",
        activeKey: null,
        temporaryPasswordHash: null,
        temporaryPasswordCiphertext: null,
        temporaryPasswordExpiresAt: null,
        resolvedAt: new Date(),
        resolvedById: userId,
        reason: "Password changed by account owner",
      },
    }),
  ]);
}
