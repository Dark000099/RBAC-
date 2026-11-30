// scripts/audit-check.mjs
// Prints the newest audit rows so the trail can be inspected from the shell.
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const count = await db.auditLog.count();
const rows = await db.auditLog.findMany({ orderBy: { timestamp: "desc" }, take: 15 });
console.log("total audit rows:", count);
for (const row of rows) {
  console.log(
    row.timestamp.toISOString(),
    row.action.padEnd(6),
    row.resource.padEnd(17),
    row.verdict.padEnd(5),
    String(row.username).padEnd(14),
    "|",
    String(row.reason).slice(0, 70),
  );
}

const clicks = await db.auditLog.findMany({ where: { action: "CLICK" }, orderBy: { timestamp: "desc" }, take: 5 });
console.log(`\nclick rows (${await db.auditLog.count({ where: { action: "CLICK" } })} total):`);
for (const row of clicks) console.log(" ", row.username, row.resource, "|", row.reason);

const graphRows = await db.auditLog.findMany({ where: { reason: "POLICY GRAPH VIEWED" }, orderBy: { timestamp: "desc" }, take: 3 });
console.log(`\ngraph rows (${await db.auditLog.count({ where: { reason: "POLICY GRAPH VIEWED" } })} total):`);
for (const row of graphRows) console.log(" ", row.username, row.role, "|", row.reason);

await db.$disconnect();
