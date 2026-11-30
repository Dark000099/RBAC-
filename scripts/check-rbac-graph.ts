import assert from "node:assert/strict";
import { createConnection } from "node:net";
import { request as httpRequest } from "node:http";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

// The matrix is editable at runtime, so pin the built-in baseline for this run
// and put the live overrides back afterwards.
const savedOverrides = await db.permissionOverride.findMany();
await db.permissionOverride.deleteMany();

const baseUrl = new URL(process.env.GRAPH_BASE_URL ?? "http://localhost:3000");
const expectedRoles = ["ADMIN", "FACULTY", "STUDENT"];
const expectedResources = [
  "STUDENTS",
  "COURSES",
  "PERMISSIONS",
  "AUDIT",
  "ACCOUNTS",
  "PASSWORD_REQUESTS",
  "SETTINGS",
];
const expectedActions = ["VIEW", "ADD", "EDIT", "DELETE"];
const expectedPolicy: Record<string, Record<string, readonly string[]>> = {
  ADMIN: {
    STUDENTS: ["VIEW", "ADD", "EDIT", "DELETE"],
    COURSES: ["VIEW", "ADD", "EDIT", "DELETE"],
    PERMISSIONS: ["VIEW"],
    AUDIT: ["VIEW"],
    ACCOUNTS: ["VIEW", "ADD", "EDIT"],
    PASSWORD_REQUESTS: ["VIEW", "EDIT"],
    SETTINGS: ["VIEW", "EDIT"],
  },
  FACULTY: {
    STUDENTS: ["VIEW", "ADD", "EDIT"],
    COURSES: ["VIEW", "ADD", "EDIT"],
    PASSWORD_REQUESTS: ["ADD"],
    SETTINGS: ["VIEW", "EDIT"],
  },
  STUDENT: {
    STUDENTS: ["VIEW"],
    COURSES: ["VIEW"],
    PASSWORD_REQUESTS: ["VIEW", "ADD"],
    SETTINGS: ["VIEW", "EDIT"],
  },
} as const;

const expectedCells = expectedRoles.flatMap((role) =>
  expectedResources.flatMap((resource) =>
    expectedActions.map((action) => ({
      role,
      resource,
      action,
      allowed: (expectedPolicy[role]?.[resource] ?? []).includes(action),
    })),
  ),
);

async function localRequest(path: string, headers: Record<string, string> = {}) {
  return new Promise<{
    status: number;
    json: () => Promise<unknown>;
    text: () => Promise<string>;
  }>((resolve, reject) => {
    const request = httpRequest({
      hostname: baseUrl.hostname,
      port: baseUrl.port || 80,
      path,
      method: "GET",
      headers,
    }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      response.on("end", () => {
        const body = Buffer.concat(chunks).toString("utf8");
        resolve({
          status: response.statusCode ?? 0,
          json: async () => JSON.parse(body),
          text: async () => body,
        });
      });
    });
    request.on("error", reject);
    request.end();
  });
}

type GraphPayload = {
  roles: string[];
  resources: string[];
  actions: string[];
  cells: Array<{ role: string; resource: string; action: string; allowed: boolean }>;
  totals: { allowed: number; denied: number };
  audit: Array<Record<string, unknown>>;
};

const policyResponse = await localRequest("/api/graph");
assert.equal(policyResponse.status, 200, "local /api/graph must be available without a role session");
const payload = await policyResponse.json() as GraphPayload;

assert.deepEqual(payload.roles, expectedRoles);
assert.deepEqual(payload.resources, expectedResources);
assert.deepEqual(payload.actions, expectedActions);
assert.equal(payload.cells.length, 84);
assert.equal(payload.cells.filter((cell: { allowed: boolean }) => cell.allowed).length, 32);
assert.equal(payload.cells.filter((cell: { allowed: boolean }) => !cell.allowed).length, 52);
assert.deepEqual(payload.cells, expectedCells);
assert.equal(payload.totals.allowed, 32);
assert.equal(payload.totals.denied, 52);
assert.ok(Array.isArray(payload.audit));

const serializedPayload = JSON.stringify(payload);
for (const forbidden of [
  "passwordHash",
  "temporaryPassword",
  "temporaryPasswordCiphertext",
  "temporaryPasswordExpiresAt",
  "APP_ENCRYPTION_KEY",
]) {
  assert.equal(serializedPayload.includes(forbidden), false, `graph payload must not expose ${forbidden}`);
}
assert.ok(
  payload.audit.every((entry: Record<string, unknown>) =>
    Object.keys(entry).every((key) => !["passwordHash", "temporaryPassword", "temporaryPasswordCiphertext"].includes(key)),
  ),
);

const htmlResponse = await localRequest("/graph");
assert.equal(htmlResponse.status, 200);
const html = await htmlResponse.text();
assert.match(html, /<canvas\b/);
assert.match(html, /<table\b/);
assert.match(html, /<caption\b/);
assert.match(html, /3D RBAC/);
assert.match(html, /aria-label="Interactive three-dimensional RBAC permission lattice"/);
assert.match(html, /prefers-reduced-motion/);
assert.match(html, /id="policy-table"/);

for (const host of ["localhost:3000", "127.0.0.1:3000", "[::1]:3000"]) {
  assert.equal((await localRequest("/graph", { Host: host })).status, 200, `Host ${host} must be accepted`);
  assert.equal((await localRequest("/api/graph", { Host: host })).status, 200, `Host ${host} must be accepted`);
}
assert.equal((await localRequest("/graph", { Host: "example.com" })).status, 403);
assert.equal((await localRequest("/api/graph", { Host: "example.com" })).status, 403);
assert.equal((await localRequest("/graph", { "X-Forwarded-For": "203.0.113.10" })).status, 403);
assert.equal((await localRequest("/api/graph", { "X-Forwarded-For": "203.0.113.10" })).status, 403);
assert.equal((await localRequest("/graph", { "X-Real-IP": "203.0.113.10" })).status, 403);
assert.equal((await localRequest("/api/graph", { "X-Real-IP": "203.0.113.10" })).status, 403);

const port5000 = await new Promise<boolean>((resolve) => {
  const socket = createConnection({ host: "127.0.0.1", port: 5000 });
  socket.once("connect", () => {
    socket.destroy();
    resolve(true);
  });
  socket.once("error", () => resolve(false));
  socket.setTimeout(1000, () => {
    socket.destroy();
    resolve(false);
  });
});
assert.equal(port5000, false, "port 5000 must not have a graph listener");

for (const row of savedOverrides) {
  await db.permissionOverride.upsert({
    where: {
      role_resource_action: {
        role: row.role,
        resource: row.resource,
        action: row.action,
      },
    },
    create: {
      role: row.role,
      resource: row.resource,
      action: row.action,
      allowed: row.allowed,
    },
    update: { allowed: row.allowed },
  });
}
await db.$disconnect();

console.log("3D graph serves the exact policy, safe audit data, and localhost-only routes on port 3000.");
