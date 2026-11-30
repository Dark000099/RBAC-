import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const base = process.env.RBAC_BASE_URL ?? "http://localhost:3000";
let failures = 0;

// The matrix is editable at runtime, so pin the built-in baseline for this run
// and put the live overrides back afterwards.
const savedOverrides = await db.permissionOverride.findMany();
await writeFile(
  path.join(tmpdir(), "rbac-overrides-backup.json"),
  JSON.stringify(savedOverrides),
);
await db.permissionOverride.deleteMany();

async function restoreOverrides() {
  await db.permissionOverride.deleteMany({
    where: { role: "FACULTY", resource: "ACCOUNTS", action: "VIEW" },
  });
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
}

async function request(path, { method = "GET", body, cookie } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await response.json(); } catch {}
  return { status: response.status, data, headers: response.headers };
}

async function requestText(path, cookie) {
  const response = await fetch(base + path, {
    headers: cookie ? { cookie } : {},
  });
  return { status: response.status, text: await response.text() };
}

async function login(username, password) {
  const response = await request("/api/auth/login", {
    method: "POST",
    body: { username, password },
  });
  if (response.status !== 200) throw new Error(`Login failed for ${username}: ${response.status}`);
  const cookies = response.headers.getSetCookie?.() ?? [response.headers.get("set-cookie")];
  return cookies.filter(Boolean).map((value) => value.split(";")[0]).join("; ");
}

function expect(label, actual, expected) {
  const pass = isDeepStrictEqual(actual, expected);
  if (!pass) failures++;
  const show = (value) => Array.isArray(value) && value.length > 12 ? `[${value.length} items]` : JSON.stringify(value);
  console.log(`${pass ? "PASS" : "FAIL"} ${label}: ${show(actual)} (expected ${show(expected)})`);
}

function findLog(logs, predicate) {
  return logs.find(predicate);
}

const admin = await login("admin", "admin123");

const anonymousRoot = await requestText("/");
expect("anonymous root status", anonymousRoot.status, 200);
expect("anonymous root avoids initializer", anonymousRoot.text.includes("initializing rbac simulator"), false);
expect("anonymous root renders sign in", anonymousRoot.text.includes("Sign in"), true);

const authenticatedRoot = await requestText("/", admin);
expect("authenticated root status", authenticatedRoot.status, 200);
expect("authenticated root avoids initializer", authenticatedRoot.text.includes("initializing rbac simulator"), false);
expect("authenticated root renders current user", authenticatedRoot.text.includes("Alice Administrator"), true);

const baseline = await request("/api/audit?limit=500", { cookie: admin });
const baselineIds = new Set((baseline.data?.logs ?? []).map((log) => log.id));
const suffix = Date.now();

const anonymousCases = [
  { method: "GET", path: "/api/students", action: "VIEW", resource: "STUDENTS" },
  { method: "POST", path: "/api/students", action: "ADD", resource: "STUDENTS" },
  { method: "GET", path: "/api/students/missing", action: "VIEW", resource: "STUDENTS" },
  { method: "PUT", path: "/api/students/missing", action: "EDIT", resource: "STUDENTS" },
  { method: "DELETE", path: "/api/students/missing", action: "DELETE", resource: "STUDENTS" },
  { method: "GET", path: "/api/courses", action: "VIEW", resource: "COURSES" },
  { method: "POST", path: "/api/courses", action: "ADD", resource: "COURSES" },
  { method: "GET", path: "/api/courses/missing", action: "VIEW", resource: "COURSES" },
  { method: "PUT", path: "/api/courses/missing", action: "EDIT", resource: "COURSES" },
  { method: "DELETE", path: "/api/courses/missing", action: "DELETE", resource: "COURSES" },
  { method: "GET", path: "/api/permissions", action: "VIEW", resource: "PERMISSIONS" },
  { method: "PATCH", path: "/api/permissions", action: "EDIT", resource: "PERMISSIONS" },
  { method: "GET", path: "/api/audit", action: "VIEW", resource: "AUDIT" },
];

for (const testCase of anonymousCases) {
  const response = await request(testCase.path, { method: testCase.method });
  expect(`anonymous ${testCase.method} ${testCase.path}`, response.status, 401);
}

await login("admin", "admin123");
const admin2 = await login("admin2", "admin321");
const faculty = await login("faculty", "faculty123");
const student = await login("student", "student123");

// UI clicks are recorded as first-class audit events.
const clickStudent = await request("/api/audit/ui", {
  method: "POST",
  cookie: student,
  body: { label: "Add student", resource: "STUDENTS" },
});
expect("student click accepted", clickStudent.status, 200);

const clickRow = (await request("/api/audit?limit=100", { cookie: admin })).data?.logs?.find((log) =>
  log.action === "CLICK" && log.resource === "STUDENTS" && log.reason === 'UI — clicked "Add student"');
expect("click stores the actor", clickRow?.username, "student");
expect("click stores the role", clickRow?.role, "STUDENT");
expect("click verdict", clickRow?.verdict, "ALLOW");
expect("click has no record id", clickRow?.resourceId, null);

expect("anonymous click rejected", (await request("/api/audit/ui", {
  method: "POST",
  body: { label: "Add student", resource: "STUDENTS" },
})).status, 401);
expect("invalid click resource rejected", (await request("/api/audit/ui", {
  method: "POST",
  cookie: student,
  body: { label: "Add student", resource: "NOT_A_RESOURCE" },
})).status, 400);
expect("empty click label rejected", (await request("/api/audit/ui", {
  method: "POST",
  cookie: student,
  body: { label: "   ", resource: "STUDENTS" },
})).status, 400);

const longClick = await request("/api/audit/ui", {
  method: "POST",
  cookie: student,
  body: { label: `${"A".repeat(200)}\n\t`, resource: "STUDENTS" },
});
expect("overlong click label accepted", longClick.status, 200);
const longClickRow = (await request("/api/audit?limit=100", { cookie: admin })).data?.logs?.find((log) =>
  log.action === "CLICK" && log.resource === "STUDENTS" && log.reason.includes("AAAA"));
expect("click label is capped and stripped", longClickRow?.reason, `UI — clicked "${"A".repeat(80)}"`);

expect("admin2 view students", (await request("/api/students", { cookie: admin2 })).status, 200);
expect("inactive faculty login denied", (await request("/api/auth/login", {
  method: "POST",
  body: { username: "teacher", password: "teacher123" },
})).status, 401);

await db.user.update({ where: { username: "student" }, data: { mustChangePassword: true } });
const forcedStudentResponse = await request("/api/students", { cookie: student });
expect("forced student records denied", forcedStudentResponse.status, 403);
expect("forced student denial code", forcedStudentResponse.data?.code, "PASSWORD_CHANGE_REQUIRED");
const forcedStudentMe = await request("/api/auth/me", { cookie: student });
expect("forced student session remains readable", forcedStudentMe.status, 200);
expect("forced student state exposed", forcedStudentMe.data?.user?.mustChangePassword, true);
await db.user.update({ where: { username: "student" }, data: { mustChangePassword: false } });

expect("admin view students", (await request("/api/students", { cookie: admin })).status, 200);
expect("faculty view students", (await request("/api/students", { cookie: faculty })).status, 200);
expect("student view students", (await request("/api/students", { cookie: student })).status, 200);

const studentBody = { rollNo: `RBAC-${suffix}`, name: "RBAC Test", course: "QA", year: 1, grade: "A" };
const courseBody = { code: `RBAC${suffix}`, title: "RBAC Test", instructor: "QA", credits: 1 };

const facultyStudent = await request("/api/students", { method: "POST", cookie: faculty, body: studentBody });
expect("faculty add student", facultyStudent.status, 200);
const facultyCourse = await request("/api/courses", { method: "POST", cookie: faculty, body: courseBody });
expect("faculty add course", facultyCourse.status, 200);

const studentId = facultyStudent.data?.student?.id;
const courseId = facultyCourse.data?.course?.id;
expect("faculty edit student", (await request(`/api/students/${studentId}`, { method: "PUT", cookie: faculty, body: { grade: "A+" } })).status, 200);
expect("faculty edit course", (await request(`/api/courses/${courseId}`, { method: "PUT", cookie: faculty, body: { credits: 2 } })).status, 200);

expect("student add student", (await request("/api/students", { method: "POST", cookie: student, body: { ...studentBody, rollNo: `RBAC-D-${suffix}` } })).status, 403);
expect("student add course", (await request("/api/courses", { method: "POST", cookie: student, body: { ...courseBody, code: `RBACD${suffix}` } })).status, 403);
expect("student edit student", (await request(`/api/students/${studentId}`, { method: "PUT", cookie: student, body: { grade: "B" } })).status, 403);
expect("student edit course", (await request(`/api/courses/${courseId}`, { method: "PUT", cookie: student, body: { credits: 3 } })).status, 403);
expect("student delete student", (await request(`/api/students/${studentId}`, { method: "DELETE", cookie: student })).status, 403);
expect("student delete course", (await request(`/api/courses/${courseId}`, { method: "DELETE", cookie: student })).status, 403);
expect("faculty delete student", (await request(`/api/students/${studentId}`, { method: "DELETE", cookie: faculty })).status, 403);
expect("faculty delete course", (await request(`/api/courses/${courseId}`, { method: "DELETE", cookie: faculty })).status, 403);

expect("edit missing student rejected", (await request("/api/students/missing-record", { method: "PUT", cookie: admin, body: { grade: "A" } })).status, 404);
expect("create student without fields rejected", (await request("/api/students", { method: "POST", cookie: admin, body: { name: "No Roll Number" } })).status, 400);

const auditAfterChanges = (await request("/api/audit?limit=500", { cookie: admin })).data?.logs ?? [];
expect("student create detail audited", auditAfterChanges.some((log) =>
  log.action === "ADD" && log.resource === "STUDENTS" && log.reason === `CREATED student ${studentBody.rollNo}`), true);
expect("student update detail audited", auditAfterChanges.some((log) =>
  log.action === "EDIT" && log.resource === "STUDENTS" && log.reason === `UPDATED student ${studentBody.rollNo} · grade A→A+`), true);
expect("student update records the record id", auditAfterChanges.find((log) =>
  log.reason === `UPDATED student ${studentBody.rollNo} · grade A→A+`)?.resourceId, studentId);
expect("course create detail audited", auditAfterChanges.some((log) =>
  log.action === "ADD" && log.resource === "COURSES" && log.reason === `CREATED course ${courseBody.code}`), true);
expect("course update detail audited", auditAfterChanges.some((log) =>
  log.action === "EDIT" && log.resource === "COURSES" && log.reason === `UPDATED course ${courseBody.code} · credits 1→2`), true);
expect("missing student failure audited", auditAfterChanges.some((log) =>
  log.action === "EDIT" && log.resource === "STUDENTS" && log.verdict === "DENY" && log.reason === "FAILED: student missing-record not found"), true);
expect("invalid student payload failure audited", auditAfterChanges.some((log) =>
  log.action === "ADD" && log.resource === "STUDENTS" && log.verdict === "DENY" && log.reason === "FAILED: rollNo, name and course are required."), true);

expect("admin view permissions", (await request("/api/permissions", { cookie: admin })).status, 200);
expect("admin view audit", (await request("/api/audit", { cookie: admin })).status, 200);
const auditStats = await request("/api/audit?limit=10", { cookie: admin });
expect("audit stats report global counts", typeof auditStats.data?.allow, "number");
expect("audit stats add up to the total", auditStats.data?.allow + auditStats.data?.deny, auditStats.data?.total);
expect("admin invalid audit limit", (await request("/api/audit?limit=abc", { cookie: admin })).status, 400);
expect("admin fractional audit limit", (await request("/api/audit?limit=1.5", { cookie: admin })).status, 400);

const clickLogs = (await request("/api/audit?limit=100", { cookie: admin })).data?.logs ?? [];
expect("click log exists", clickLogs.some((log) => log.action === "CLICK"), true);

const filteredByAction = await request("/api/audit?limit=100&action=CLICK", { cookie: admin });
expect("action filter returns only clicks", filteredByAction.data?.logs?.every((log) => log.action === "CLICK"), true);
expect("action filter counts match rows", filteredByAction.data?.allow + filteredByAction.data?.deny, filteredByAction.data?.total);

const securityOnly = await request("/api/audit?limit=100&action=SECURITY", { cookie: admin });
expect("security filter excludes clicks", securityOnly.data?.logs?.some((log) => log.action === "CLICK"), false);

const filteredByUser = await request("/api/audit?limit=100&user=student", { cookie: admin });
expect("user filter returns only that user", filteredByUser.data?.logs?.every((log) => log.username.includes("student")), true);

const filteredBySearch = await request(`/api/audit?limit=100&q=${encodeURIComponent("Add student")}`, { cookie: admin });
expect("search filter finds the click", filteredBySearch.data?.logs?.some((log) => log.reason.includes("Add student")), true);

const filteredByVerdict = await request("/api/audit?limit=100&verdict=DENY", { cookie: admin });
expect("verdict filter returns only denials", filteredByVerdict.data?.logs?.every((log) => log.verdict === "DENY"), true);

const emptyFilter = await request("/api/audit?limit=100&q=zzz-no-such-event", { cookie: admin });
expect("empty filter is empty", emptyFilter.data?.logs?.length, 0);
expect("empty filter total", emptyFilter.data?.total, 0);
expect("empty filter allow", emptyFilter.data?.allow, 0);
expect("empty filter deny", emptyFilter.data?.deny, 0);

const paged = await request("/api/audit?limit=5&offset=5", { cookie: admin });
expect("paged page size", paged.data?.logs?.length, 5);

expect("unknown action filter rejected", (await request("/api/audit?action=NOPE", { cookie: admin })).status, 400);
expect("unknown resource filter rejected", (await request("/api/audit?resource=NOPE", { cookie: admin })).status, 400);
expect("unknown verdict filter rejected", (await request("/api/audit?verdict=NOPE", { cookie: admin })).status, 400);
expect("negative offset rejected", (await request("/api/audit?offset=-1", { cookie: admin })).status, 400);
expect("fractional offset rejected", (await request("/api/audit?offset=1.5", { cookie: admin })).status, 400);
expect("faculty view permissions", (await request("/api/permissions", { cookie: faculty })).status, 403);
expect("faculty view audit", (await request("/api/audit", { cookie: faculty })).status, 403);
expect("student view permissions", (await request("/api/permissions", { cookie: student })).status, 403);
expect("student view audit", (await request("/api/audit", { cookie: student })).status, 403);

const matrix = await request("/api/permissions", { cookie: admin });
const matrixResources = ["STUDENTS", "COURSES", "PERMISSIONS", "AUDIT", "ACCOUNTS", "PASSWORD_REQUESTS", "SETTINGS"];
expect("matrix resources", matrix.data?.resources, matrixResources);
const approvedPermissions = {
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
};
const expectedCells = Object.entries(approvedPermissions).flatMap(([role, resources]) =>
  matrixResources.flatMap((resource) =>
    ["VIEW", "ADD", "EDIT", "DELETE"].map((action) => ({
      role,
      resource,
      action,
      allowed: resources[resource]?.includes(action) ?? false,
    }))
  )
);
expect("matrix cells", matrix.data?.cells, expectedCells);

// Editable policy: an admin flips a cell, enforcement and the graph follow, the flip is reverted.
const facultyAccountsView = { role: "FACULTY", resource: "ACCOUNTS", action: "VIEW" };
const findCell = (payload, cell) =>
  payload?.cells?.find((candidate) =>
    candidate.role === cell.role &&
    candidate.resource === cell.resource &&
    candidate.action === cell.action);

expect("admin may edit matrix", matrix.data?.canEdit, true);

const grant = await request("/api/permissions", {
  method: "PATCH",
  cookie: admin,
  body: { ...facultyAccountsView, allowed: true },
});
expect("admin grants faculty account view", grant.status, 200);
expect("faculty reads accounts after grant", (await request("/api/accounts", { cookie: faculty })).status, 200);

const grantedMatrix = await request("/api/permissions", { cookie: admin });
expect("granted cell is allowed", findCell(grantedMatrix.data, facultyAccountsView)?.allowed, true);
expect("granted cell is marked modified", grantedMatrix.data?.modified?.some((cell) =>
  cell.role === "FACULTY" && cell.resource === "ACCOUNTS" && cell.action === "VIEW"), true);

const grantedGraph = await request("/api/graph");
expect("graph shows granted edge", grantedGraph.data?.allowed?.some((edge) =>
  edge.role === "FACULTY" && edge.resource === "ACCOUNTS" && edge.action === "VIEW"), true);
expect("graph allowed total", grantedGraph.data?.totals?.allowed, 33);

const auditRowsBeforeHead = await db.auditLog.count();
const auditHead = await request("/api/audit/head", { cookie: admin });
expect("audit head status", auditHead.status, 200);
expect("audit head polling writes no audit rows", await db.auditLog.count(), auditRowsBeforeHead);
const newestEvent = (await request("/api/audit?limit=50", { cookie: admin })).data?.logs?.find((log) =>
  !(log.action === "VIEW" && log.resource === "AUDIT"));
expect("audit head matches newest event", auditHead.data?.id, newestEvent?.id);
expect("faculty cannot read audit head", (await request("/api/audit/head", { cookie: faculty })).status, 403);
expect("anonymous cannot read audit head", (await request("/api/audit/head")).status, 401);

const graphRowsBefore = await db.auditLog.count({ where: { resource: "PERMISSIONS", action: "VIEW" } });
await requestText("/graph", admin);
const graphRowsAfter = await db.auditLog.count({ where: { resource: "PERMISSIONS", action: "VIEW" } });
expect("graph page writes one row", graphRowsAfter - graphRowsBefore, 1);
expect("graph page names the actor", (await db.auditLog.findFirst({
  where: { resource: "PERMISSIONS", action: "VIEW", reason: "POLICY GRAPH VIEWED" },
  orderBy: { timestamp: "desc" },
}))?.username, "admin");

expect("faculty cannot edit matrix", (await request("/api/permissions", {
  method: "PATCH",
  cookie: faculty,
  body: { ...facultyAccountsView, allowed: false },
})).status, 403);
expect("admin cannot revoke own matrix view", (await request("/api/permissions", {
  method: "PATCH",
  cookie: admin,
  body: { role: "ADMIN", resource: "PERMISSIONS", action: "VIEW", allowed: false },
})).status, 400);
expect("unknown role rejected", (await request("/api/permissions", {
  method: "PATCH",
  cookie: admin,
  body: { role: "GHOST", resource: "ACCOUNTS", action: "VIEW", allowed: true },
})).status, 400);

const revoke = await request("/api/permissions", {
  method: "PATCH",
  cookie: admin,
  body: { ...facultyAccountsView, allowed: false },
});
expect("admin revokes faculty account view", revoke.status, 200);
expect("faculty blocked after revoke", (await request("/api/accounts", { cookie: faculty })).status, 403);

const restoredMatrix = await request("/api/permissions", { cookie: admin });
expect("revoked cell is denied", findCell(restoredMatrix.data, facultyAccountsView)?.allowed, false);
expect("restored matrix has no modified cells", restoredMatrix.data?.modified, []);
expect("graph allowed total restored", (await request("/api/graph")).data?.totals?.allowed, 32);

const policyAudit = (await request("/api/audit?limit=500", { cookie: admin })).data?.logs ?? [];
expect("policy edit audited", policyAudit.some((log) =>
  log.username === "admin" && log.action === "EDIT" && log.resource === "PERMISSIONS" && log.verdict === "ALLOW"), true);
expect("policy edit logs the transition", policyAudit.some((log) =>
  log.reason === "POLICY EDIT — FACULTY VIEW on ACCOUNTS: DENY → ALLOW"), true);

const recoveryUsername = `r${suffix}`;
const recoveryPassword = "Initial123!";
const createdRecovery = await request("/api/accounts", {
  method: "POST",
  cookie: admin,
  body: {
    username: recoveryUsername,
    name: "Recovery Student",
    role: "STUDENT",
    password: recoveryPassword,
  },
});
expect("admin creates account", createdRecovery.status, 200);
expect("new account requires password change", createdRecovery.data?.account?.mustChangePassword, true);
expect("new account response excludes password", Object.hasOwn(createdRecovery.data?.account ?? {}, "passwordHash"), false);

const admin2Username = `a${suffix}`;
const admin2Created = await request("/api/accounts", {
  method: "POST",
  cookie: admin2,
  body: {
    username: admin2Username,
    name: "Admin2 Created Account",
    role: "FACULTY",
    password: "Initial123!",
  },
});
expect("admin2 creates account", admin2Created.status, 200);
expect("admin2 lists accounts", (await request("/api/accounts", { cookie: admin2 })).status, 200);

const accountList = await request("/api/accounts", { cookie: admin });
expect("admin lists accounts", accountList.status, 200);
expect("admin account list includes new account", accountList.data?.accounts?.some((account) => account.username === recoveryUsername), true);
expect("admin account list excludes password fields", JSON.stringify(accountList.data).includes("passwordHash"), false);
expect("admin account list excludes temporary fields", JSON.stringify(accountList.data).includes("temporaryPassword"), false);
expect("faculty cannot list accounts", (await request("/api/accounts", { cookie: faculty })).status, 403);
expect("student cannot list accounts", (await request("/api/accounts", { cookie: student })).status, 403);

expect("duplicate username rejected", (await request("/api/accounts", {
  method: "POST",
  cookie: admin,
  body: { username: recoveryUsername, name: "Duplicate", role: "STUDENT", password: recoveryPassword },
})).status, 409);
expect("invalid username rejected", (await request("/api/accounts", {
  method: "POST",
  cookie: admin,
  body: { username: "bad user", name: "Invalid", role: "STUDENT", password: recoveryPassword },
})).status, 400);
expect("weak account password rejected", (await request("/api/accounts", {
  method: "POST",
  cookie: admin,
  body: { username: `w${suffix}`, name: "Weak", role: "STUDENT", password: "short" },
})).status, 400);

const recoveryId = createdRecovery.data?.account?.id;
const recoverySession = await login(recoveryUsername, recoveryPassword);
expect("new account logs in", recoverySession.length > 0, true);
expect("new account forced records denied", (await request("/api/students", { cookie: recoverySession })).status, 403);
expect("new account forced denial code", (await request("/api/students", { cookie: recoverySession })).data?.code, "PASSWORD_CHANGE_REQUIRED");
expect("new account settings readable", (await request("/api/settings", { cookie: recoverySession })).status, 200);
const recoveryTempPassword = "AdminTemp456!";
expect("admin issues temp password to recovery account", (await request(`/api/accounts/${recoveryId}/reset-password`, {
  method: "POST",
  cookie: admin,
  body: { temporaryPassword: recoveryTempPassword, confirmTemporaryPassword: recoveryTempPassword },
})).status, 200);
expect("current password still logs in while temp password pending", (await request("/api/auth/login", {
  method: "POST",
  body: { username: recoveryUsername, password: recoveryPassword },
})).status, 200);
expect("admin temp password also logs in", (await request("/api/auth/login", {
  method: "POST",
  body: { username: recoveryUsername, password: recoveryTempPassword },
})).status, 200);
expect("current password changes password while temp password pending", (await request("/api/settings/password", {
  method: "POST",
  cookie: recoverySession,
  body: {
    currentPassword: recoveryPassword,
    newPassword: "Changed123!",
    confirmPassword: "Changed123!",
  },
})).status, 200);
expect("admin temp password rejected after replacement", (await request("/api/auth/login", {
  method: "POST",
  body: { username: recoveryUsername, password: recoveryTempPassword },
})).status, 401);
expect("old initial password rejected", (await request("/api/auth/login", {
  method: "POST",
  body: { username: recoveryUsername, password: recoveryPassword },
})).status, 401);
const changedRecoverySession = await login(recoveryUsername, "Changed123!");
expect("replacement password accepted", changedRecoverySession.length > 0, true);
expect("replacement removes forced gate", (await request("/api/students", { cookie: changedRecoverySession })).status, 200);

const admin2AccountId = admin2Created.data?.account?.id;
const admin2TargetSession = await login(admin2Username, "Initial123!");
expect("admin2 deactivates account", (await request(`/api/accounts/${admin2AccountId}`, {
  method: "PATCH",
  cookie: admin2,
  body: { status: "DEACTIVATED" },
})).status, 200);
expect("deactivated account cannot log in", (await request("/api/auth/login", {
  method: "POST",
  body: { username: admin2Username, password: "Initial123!" },
})).status, 401);
const deactivatedSession = await request("/api/auth/me", { cookie: admin2TargetSession });
expect("deactivated account session invalidated", deactivatedSession.status, 200);
expect("deactivated account session has no user", deactivatedSession.data?.user, null);
expect("admin2 reactivates account", (await request(`/api/accounts/${admin2AccountId}`, {
  method: "PATCH",
  cookie: admin2,
  body: { status: "ACTIVE" },
})).status, 200);
expect("faculty cannot reset account", (await request(`/api/accounts/${admin2AccountId}/reset-password`, {
  method: "POST",
  cookie: faculty,
})).status, 403);
expect("student cannot reset account", (await request(`/api/accounts/${admin2AccountId}/reset-password`, {
  method: "POST",
  cookie: student,
})).status, 403);
const admin2Self = await request("/api/auth/me", { cookie: admin2 });
expect("admin2 cannot reset self through accounts", (await request(`/api/accounts/${admin2Self.data?.user?.id}/reset-password`, {
  method: "POST",
  cookie: admin2,
})).status, 400);
const directTemporaryPassword = "AdminChosenTemp123!";
const admin2DirectReset = await request(`/api/accounts/${admin2AccountId}/reset-password`, {
  method: "POST",
  cookie: admin2,
  body: {
    temporaryPassword: directTemporaryPassword,
    confirmTemporaryPassword: directTemporaryPassword,
  },
});
expect("admin2 issues direct reset", admin2DirectReset.status, 200);
expect("direct reset response excludes temporary password", JSON.stringify(admin2DirectReset.data).includes(directTemporaryPassword), false);
const directResetSettings = await request("/api/settings", { cookie: admin2TargetSession });
expect("direct reset target sees admin-chosen password", directResetSettings.data?.temporaryPassword, directTemporaryPassword);
expect("other admin cannot see direct reset password", (await request("/api/settings", { cookie: admin })).data?.temporaryPassword, null);
expect("faculty cannot see direct reset password", (await request("/api/settings", { cookie: faculty })).data?.temporaryPassword, null);
expect("direct temporary password logs in", (await request("/api/auth/login", {
  method: "POST",
  body: { username: admin2Username, password: directTemporaryPassword },
})).status, 200);
expect("direct reset forces password change", (await request("/api/students", { cookie: admin2TargetSession })).status, 403);
expect("direct reset target changes password", (await request("/api/settings/password", {
  method: "POST",
  cookie: admin2TargetSession,
  body: {
    currentPassword: directTemporaryPassword,
    newPassword: "Admin2Reset456!",
    confirmPassword: "Admin2Reset456!",
  },
})).status, 200);
expect("direct temporary password rejected after replacement", (await request("/api/auth/login", {
  method: "POST",
  body: { username: admin2Username, password: directTemporaryPassword },
})).status, 401);

const facultyRequest = await request("/api/password-requests", {
  method: "POST",
  cookie: admin2TargetSession,
  body: { recipient: "student" },
});
expect("faculty creates own reset request", facultyRequest.status, 200);
expect("faculty request remains self-targeted", facultyRequest.data?.request?.username, admin2Username);
expect("faculty request source", facultyRequest.data?.request?.source, "FACULTY");
expect("duplicate active faculty request rejected", (await request("/api/password-requests", {
  method: "POST",
  cookie: admin2TargetSession,
})).status, 409);
const facultyTemporaryPassword = "FacultyChosenTemp123!";
const facultyIssued = await request(`/api/password-requests/${facultyRequest.data?.request?.id}/generate-password`, {
  method: "POST",
  cookie: admin,
  body: {
    temporaryPassword: facultyTemporaryPassword,
    confirmTemporaryPassword: facultyTemporaryPassword,
  },
});
expect("admin issues faculty temporary password", facultyIssued.status, 200);
expect("faculty sees admin-chosen password", (await request("/api/settings", { cookie: admin2TargetSession })).data?.temporaryPassword, facultyTemporaryPassword);
expect("faculty temporary password logs in", (await request("/api/auth/login", {
  method: "POST",
  body: { username: admin2Username, password: facultyTemporaryPassword },
})).status, 200);
expect("faculty temporary password forces change", (await request("/api/students", { cookie: admin2TargetSession })).status, 403);
expect("faculty replaces temporary password", (await request("/api/settings/password", {
  method: "POST",
  cookie: admin2TargetSession,
  body: {
    currentPassword: facultyTemporaryPassword,
    newPassword: "FacultyRecovered456!",
    confirmPassword: "FacultyRecovered456!",
  },
})).status, 200);
expect("faculty temporary password rejected after replacement", (await request("/api/auth/login", {
  method: "POST",
  body: { username: admin2Username, password: facultyTemporaryPassword },
})).status, 401);

expect("wrong current password rejected", (await request("/api/settings/password", {
  method: "POST",
  cookie: changedRecoverySession,
  body: {
    currentPassword: "WrongPassword!",
    newPassword: "Replacement456!",
    confirmPassword: "Replacement456!",
  },
})).status, 400);
expect("weak replacement password rejected", (await request("/api/settings/password", {
  method: "POST",
  cookie: changedRecoverySession,
  body: {
    currentPassword: "Changed123!",
    newPassword: "short",
    confirmPassword: "short",
  },
})).status, 400);
expect("mismatched replacement password rejected", (await request("/api/settings/password", {
  method: "POST",
  cookie: changedRecoverySession,
  body: {
    currentPassword: "Changed123!",
    newPassword: "Replacement456!",
    confirmPassword: "Replacement789!",
  },
})).status, 400);
expect("unchanged replacement password rejected", (await request("/api/settings/password", {
  method: "POST",
  cookie: changedRecoverySession,
  body: {
    currentPassword: "Changed123!",
    newPassword: "Changed123!",
    confirmPassword: "Changed123!",
  },
})).status, 400);

const studentRequest = await request("/api/password-requests", {
  method: "POST",
  cookie: changedRecoverySession,
  body: { recipient: "faculty" },
});
expect("student creates own reset request", studentRequest.status, 200);
expect("student request remains self-targeted", studentRequest.data?.request?.username, recoveryUsername);
expect("student request source", studentRequest.data?.request?.source, "STUDENT");
expect("student request starts pending", studentRequest.data?.request?.status, "PENDING");
expect("duplicate active student request rejected", (await request("/api/password-requests", {
  method: "POST",
  cookie: changedRecoverySession,
})).status, 409);
expect("faculty cannot list password requests", (await request("/api/password-requests", { cookie: faculty })).status, 403);
const adminRequests = await request("/api/password-requests", { cookie: admin });
expect("admin lists password requests", adminRequests.status, 200);
expect("admin request list excludes temporary ciphertext", JSON.stringify(adminRequests.data).includes("temporaryPasswordCiphertext"), false);

const requestId = studentRequest.data?.request?.id;
const studentTemporaryPassword = "StudentChosenTemp123!";
const issuedRequest = await request(`/api/password-requests/${requestId}/generate-password`, {
  method: "POST",
  cookie: admin,
  body: {
    temporaryPassword: studentTemporaryPassword,
    confirmTemporaryPassword: studentTemporaryPassword,
  },
});
expect("admin issues temporary password", issuedRequest.status, 200);
expect("issued request state", issuedRequest.data?.request?.status, "TEMP_PASSWORD_ISSUED");
expect("admin response excludes temporary plaintext", JSON.stringify(issuedRequest.data).includes(studentTemporaryPassword), false);
expect("student sees admin-chosen password", (await request("/api/settings", { cookie: changedRecoverySession })).data?.temporaryPassword, studentTemporaryPassword);
expect("faculty cannot see student temporary password", (await request("/api/settings", { cookie: faculty })).data?.temporaryPassword, null);
expect("forced student cannot read records", (await request("/api/students", { cookie: changedRecoverySession })).status, 403);
expect("forced student denial code", (await request("/api/students", { cookie: changedRecoverySession })).data?.code, "PASSWORD_CHANGE_REQUIRED");
const temporaryPassword = studentTemporaryPassword;
expect("student changes temporary password", (await request("/api/settings/password", {
  method: "POST",
  cookie: changedRecoverySession,
  body: {
    currentPassword: temporaryPassword,
    newPassword: "Recovered456!",
    confirmPassword: "Recovered456!",
  },
})).status, 200);
expect("temporary password rejected after replacement", (await request("/api/auth/login", {
  method: "POST",
  body: { username: recoveryUsername, password: temporaryPassword },
})).status, 401);
expect("replacement student password accepted", (await request("/api/auth/login", {
  method: "POST",
  body: { username: recoveryUsername, password: "Recovered456!" },
})).status, 200);
expect("changed student request completed", (await request("/api/password-requests", { cookie: admin })).data?.requests?.find((item) => item.id === requestId)?.status, "COMPLETED");

const rejectedRequest = await request("/api/password-requests", {
  method: "POST",
  cookie: changedRecoverySession,
});
expect("student creates request for rejection", rejectedRequest.status, 200);
const rejectedRequestId = rejectedRequest.data?.request?.id;
expect("student cannot issue own recovery", (await request(`/api/password-requests/${rejectedRequestId}/generate-password`, {
  method: "POST",
  cookie: changedRecoverySession,
})).status, 403);
expect("student cannot reject own recovery", (await request(`/api/password-requests/${rejectedRequestId}/reject`, {
  method: "POST",
  cookie: changedRecoverySession,
})).status, 403);
const rejected = await request(`/api/password-requests/${rejectedRequestId}/reject`, {
  method: "POST",
  cookie: admin2,
});
expect("admin2 rejects pending request", rejected.status, 200);
expect("rejected request state", rejected.data?.request?.status, "REJECTED");
expect("issued request cannot be rejected", (await request(`/api/password-requests/${requestId}/reject`, {
  method: "POST",
  cookie: admin,
})).status, 409);

const expiringRequest = await request("/api/password-requests", {
  method: "POST",
  cookie: changedRecoverySession,
});
expect("student creates request for expiry", expiringRequest.status, 200);
const expiringRequestId = expiringRequest.data?.request?.id;
const expiringTemporaryPassword = "ExpiringTemp123!";
expect("admin issues expiring credential", (await request(`/api/password-requests/${expiringRequestId}/generate-password`, {
  method: "POST",
  cookie: admin,
  body: {
    temporaryPassword: expiringTemporaryPassword,
    confirmTemporaryPassword: expiringTemporaryPassword,
  },
})).status, 200);
await db.passwordRequest.update({
  where: { id: expiringRequestId },
  data: { temporaryPasswordExpiresAt: new Date(Date.now() - 1000) },
});
const expiredSettings = await request("/api/settings", { cookie: changedRecoverySession });
expect("expired request state", expiredSettings.data?.requests?.find((item) => item.id === expiringRequestId)?.status, "EXPIRED");
expect("expired temporary password hidden", expiredSettings.data?.temporaryPassword, null);
expect("expired recovery retains forced change", expiredSettings.data?.user?.mustChangePassword, true);
expect("student cannot request while forced change remains", (await request("/api/password-requests", {
  method: "POST",
  cookie: changedRecoverySession,
})).status, 403);
const reissuedTemporaryPassword = "ReissuedTemp123!";
expect("admin reissues expired recovery", (await request(`/api/accounts/${recoveryId}/reset-password`, {
  method: "POST",
  cookie: admin,
  body: {
    temporaryPassword: reissuedTemporaryPassword,
    confirmTemporaryPassword: reissuedTemporaryPassword,
  },
})).status, 200);
const reissuedSettings = await request("/api/settings", { cookie: changedRecoverySession });
expect("reissued temporary password reaches target", reissuedSettings.data?.temporaryPassword, reissuedTemporaryPassword);
expect("target replaces reissued credential", (await request("/api/settings/password", {
  method: "POST",
  cookie: changedRecoverySession,
  body: {
    currentPassword: reissuedTemporaryPassword,
    newPassword: "AfterExpiry456!",
    confirmPassword: "AfterExpiry456!",
  },
})).status, 200);
expect("replacement releases forced change", (await request("/api/auth/me", { cookie: changedRecoverySession })).data?.user?.mustChangePassword, false);
const postExpiryRequest = await request("/api/password-requests", {
  method: "POST",
  cookie: changedRecoverySession,
});
expect("student can request again after replacement", postExpiryRequest.status, 200);
expect("admin rejects post-expiry request", (await request(`/api/password-requests/${postExpiryRequest.data?.request?.id}/reject`, {
  method: "POST",
  cookie: admin,
})).status, 200);

expect("admin deactivates account", (await request(`/api/accounts/${recoveryId}`, {
  method: "PATCH",
  cookie: admin,
  body: { status: "DEACTIVATED" },
})).status, 200);
expect("deactivated account cannot log in", (await request("/api/auth/login", {
  method: "POST",
  body: { username: recoveryUsername, password: "Changed123!" },
})).status, 401);
expect("admin reactivates account", (await request(`/api/accounts/${recoveryId}`, {
  method: "PATCH",
  cookie: admin,
  body: { status: "ACTIVE" },
})).status, 200);
const adminMe = await request("/api/auth/me", { cookie: admin });
expect("admin cannot deactivate self", (await request(`/api/accounts/${adminMe.data?.user?.id}`, {
  method: "PATCH",
  cookie: admin,
  body: { status: "DEACTIVATED" },
})).status, 400);

const facultyMe = await request("/api/auth/me", { cookie: faculty });
expect("faculty session omits audit permission", facultyMe.data?.user?.permissions?.AUDIT, undefined);
expect("faculty session omits matrix permission", facultyMe.data?.user?.permissions?.PERMISSIONS, undefined);
expect("faculty session includes edit permission", facultyMe.data?.user?.permissions?.STUDENTS?.includes("EDIT"), true);
const studentMe = await request("/api/auth/me", { cookie: student });
expect("student session omits edit permission", studentMe.data?.user?.permissions?.STUDENTS?.includes("EDIT"), false);

const legacyUsername = `legacy-${suffix}`;
await db.user.create({
  data: {
    username: legacyUsername,
    name: "Legacy Login Test",
    role: "FACULTY",
    passwordHash: createHash("sha256").update("legacy-password").digest("hex"),
  },
});
await login(legacyUsername, "legacy-password");
const rehashedLegacy = await db.user.findUnique({ where: { username: legacyUsername } });
expect("legacy login upgraded to scrypt", rehashedLegacy?.passwordHash.startsWith("scrypt$"), true);
await db.user.update({ where: { username: legacyUsername }, data: { status: "DEACTIVATED" } });

const unknownUser = `missing-${suffix}`;
expect("unknown login denied", (await request("/api/auth/login", { method: "POST", body: { username: unknownUser, password: "wrong" } })).status, 401);
const incompleteUser = `incomplete-${suffix}`;
expect("incomplete login rejected", (await request("/api/auth/login", { method: "POST", body: { username: incompleteUser } })).status, 400);
expect("null login rejected", (await request("/api/auth/login", { method: "POST", body: null })).status, 400);
const logoutResponse = await request("/api/auth/logout", { method: "POST", cookie: student });
expect("student logout", logoutResponse.status, 200);
const clearedSession = logoutResponse.headers.getSetCookie?.().find((value) => value.startsWith("rbac_session_uid=;"));
expect("logout clears session cookie", clearedSession?.includes("Expires=Thu, 01 Jan 1970"), true);

const audit = await request("/api/audit?limit=500", { cookie: admin });
const logs = (audit.data?.logs ?? []).filter((log) => !baselineIds.has(log.id));

for (const testCase of anonymousCases) {
  const denial = findLog(logs, (log) =>
    log.username === "(anonymous)" &&
    log.action === testCase.action &&
    log.resource === testCase.resource &&
    log.reason === "DENIED: not authenticated"
  );
  expect(`anonymous ${testCase.method} ${testCase.path} verdict`, denial?.verdict, "DENY");
  expect(`anonymous ${testCase.method} ${testCase.path} role`, denial?.role, null);
}

const anonymousDenials = logs.filter((log) =>
  log.username === "(anonymous)" && log.reason === "DENIED: not authenticated"
);
const denialCounts = anonymousDenials.reduce((counts, log) => {
  const key = `${log.action}:${log.resource}`;
  counts[key] = (counts[key] ?? 0) + 1;
  return counts;
}, {});
expect("anonymous denial coverage", denialCounts, {
  "VIEW:STUDENTS": 2,
  "ADD:STUDENTS": 1,
  "EDIT:STUDENTS": 1,
  "DELETE:STUDENTS": 1,
  "VIEW:COURSES": 2,
  "ADD:COURSES": 1,
  "EDIT:COURSES": 1,
  "DELETE:COURSES": 1,
  "VIEW:PERMISSIONS": 1,
  "EDIT:PERMISSIONS": 1,
  "VIEW:AUDIT": 1,
  "CLICK:AUDIT": 1,
});

const failedLogin = findLog(logs, (log) => log.username === unknownUser);
expect("failed login verdict", failedLogin?.verdict, "DENY");
expect("failed login action", failedLogin?.action, "LOGIN");
expect("failed login resource", failedLogin?.resource, "SESSION");
expect("failed login role", failedLogin?.role, null);

const incompleteLogin = findLog(logs, (log) => log.username === incompleteUser);
expect("incomplete login verdict", incompleteLogin?.verdict, "DENY");
expect("incomplete login action", incompleteLogin?.action, "LOGIN");
expect("incomplete login resource", incompleteLogin?.resource, "SESSION");
expect("incomplete login role", incompleteLogin?.role, null);

const nullLogin = findLog(logs, (log) =>
  log.username === "(unknown)" &&
  log.reason === "AUTHENTICATION FAILED — username and password required"
);
expect("null login verdict", nullLogin?.verdict, "DENY");
expect("null login action", nullLogin?.action, "LOGIN");
expect("null login resource", nullLogin?.resource, "SESSION");
expect("null login role", nullLogin?.role, null);

for (const name of ["Alice Administrator", "Prof. Tanvir Kumar", "Riya Sharma"]) {
  const success = findLog(logs, (log) => log.reason === `AUTHENTICATION SUCCESS — ${name} logged in`);
  expect(`${name} login action`, success?.action, "LOGIN");
  expect(`${name} login resource`, success?.resource, "SESSION");
}

const logout = findLog(logs, (log) => log.reason === "LOGOUT — Riya Sharma logged out");
expect("logout action", logout?.action, "LOGOUT");
expect("logout resource", logout?.resource, "SESSION");

expect("admin delete student", (await request(`/api/students/${studentId}`, { method: "DELETE", cookie: admin })).status, 200);
expect("admin delete course", (await request(`/api/courses/${courseId}`, { method: "DELETE", cookie: admin })).status, 200);
expect("student delete detail audited", (await request("/api/audit?limit=100", { cookie: admin })).data?.logs?.some((log) =>
  log.action === "DELETE" && log.resource === "STUDENTS" && log.reason === `DELETED student ${studentBody.rollNo}`), true);
expect("course delete detail audited", (await request("/api/audit?limit=100", { cookie: admin })).data?.logs?.some((log) =>
  log.action === "DELETE" && log.resource === "COURSES" && log.reason === `DELETED course ${courseBody.code}`), true);

await restoreOverrides();

console.log(`FAILURES=${failures}`);
await db.$disconnect();
process.exitCode = failures ? 1 : 0;
