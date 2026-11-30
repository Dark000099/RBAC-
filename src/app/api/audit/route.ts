// /api/audit — Admin-only audit log reader.
import { NextRequest, NextResponse } from "next/server";
import { Action, Prisma, Resource, Verdict } from "@prisma/client";
import { db } from "@/lib/db";
import { authorize } from "@/lib/auth";

const ACTION_FILTERS = new Set<string>(["ALL", "SECURITY", ...Object.values(Action)]);
const RESOURCE_FILTERS = new Set<string>(["ALL", ...Object.values(Resource)]);
const VERDICT_FILTERS = new Set<string>(["ALL", ...Object.values(Verdict)]);

export async function GET(req: NextRequest) {
  const auth = await authorize(Action.VIEW, Resource.AUDIT);
  if (!auth.ok) return auth.response;

  const params = new URL(req.url).searchParams;
  const rawLimit = params.get("limit");
  const limit = rawLimit === null ? 100 : Number(rawLimit);
  if (!Number.isInteger(limit)) {
    return NextResponse.json(
      { ok: false, error: "Limit must be an integer." },
      { status: 400 }
    );
  }

  const action = params.get("action") ?? "ALL";
  if (!ACTION_FILTERS.has(action)) {
    return NextResponse.json(
      { ok: false, error: "Unknown action filter." },
      { status: 400 }
    );
  }
  const resource = params.get("resource") ?? "ALL";
  if (!RESOURCE_FILTERS.has(resource)) {
    return NextResponse.json(
      { ok: false, error: "Unknown resource filter." },
      { status: 400 }
    );
  }
  const verdict = params.get("verdict") ?? "ALL";
  if (!VERDICT_FILTERS.has(verdict)) {
    return NextResponse.json(
      { ok: false, error: "Unknown verdict filter." },
      { status: 400 }
    );
  }
  const rawOffset = params.get("offset");
  const offset = rawOffset === null ? 0 : Number(rawOffset);
  if (!Number.isInteger(offset) || offset < 0) {
    return NextResponse.json(
      { ok: false, error: "Offset must be a non-negative integer." },
      { status: 400 }
    );
  }

  const q = (params.get("q") ?? "").trim();
  const user = (params.get("user") ?? "").trim();

  const where: Prisma.AuditLogWhereInput = {};
  if (q) {
    const needle = q.toLowerCase();
    const matches: Prisma.AuditLogWhereInput[] = [
      { username: { contains: q } },
      { reason: { contains: q } },
    ];
    // `resource` is an enum, so it cannot be matched with `contains`.
    const resources = Object.values(Resource).filter((value) => value.toLowerCase().includes(needle));
    if (resources.length > 0) matches.push({ resource: { in: resources } });
    where.OR = matches;
  }
  if (user) where.username = { contains: user };
  if (action === "SECURITY") where.action = { not: Action.CLICK };
  else if (action !== "ALL") where.action = action as Action;
  if (resource !== "ALL") where.resource = resource as Resource;
  if (verdict !== "ALL") where.verdict = verdict as Verdict;

  const logs = await db.auditLog.findMany({
    where,
    orderBy: { timestamp: "desc" },
    skip: offset,
    take: Math.min(Math.max(limit, 1), 500),
    include: { user: { select: { name: true } } },
  });
  const [total, byVerdict] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.groupBy({ by: ["verdict"], where, _count: { _all: true } }),
  ]);

  return NextResponse.json({
    ok: true,
    total,
    allow: byVerdict.find((group) => group.verdict === "ALLOW")?._count._all ?? 0,
    deny: byVerdict.find((group) => group.verdict === "DENY")?._count._all ?? 0,
    logs: logs.map((log) => ({
      id: log.id,
      timestamp: log.timestamp.toISOString(),
      username: log.username,
      role: log.role,
      action: log.action,
      resource: log.resource,
      resourceId: log.resourceId,
      verdict: log.verdict,
      reason: log.reason,
    })),
  });
}
