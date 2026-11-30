# RBAC Role Pages Corrective Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the approved role policy aligned across dashboard controls, API authorization, and audit records while preserving repeatable regression checks.

**Architecture:** `PERMISSIONS_MATRIX` remains the single policy source. Login/me responses carry the current role's server-computed permissions for UI rendering; every protected API independently re-checks the database role. Audit records represent authorization decisions separately from authentication events.

**Tech Stack:** Next.js 16 App Router, TypeScript, Prisma, SQLite, Node test scripts.

**Spec:** `README.md` role-policy table and `src/lib/rbac.ts` approved matrix.

## Global Constraints

- Admin: full CRUD on Students/Courses plus Matrix/Audit access.
- Teacher: View/Add/Edit Students/Courses only; no Delete, Matrix, or Audit.
- Student: View Students/Courses only; no Matrix or Audit.
- Missing permission combinations remain default-deny.
- UI restrictions must not replace server-side authorization.
- No new dependency, separate role URL, or unrelated refactor.
- This checkout is not a Git repository; omit commit steps.

## Review Focus

- A Teacher/Student must receive 403 from Matrix/Audit APIs even when called directly.
- Anonymous protected requests must return 401 and leave an attributable DENY record.
- Login/logout records must not masquerade as Audit resource grants.
- Teacher Add/Edit controls must remain enabled while Delete remains disabled.
- Student controls must remain read-only.

---

### Task 1: Accurate audit events and anonymous denials

**Files:**
- Create: `scripts/check-rbac-api.mjs`
- Modify: `prisma/schema.prisma`
- Modify: `src/lib/audit.ts`
- Modify: `src/app/api/auth/login/route.ts`
- Modify: `src/app/api/auth/logout/route.ts`
- Modify: `src/app/api/{audit,permissions,students,courses}/route.ts`
- Modify: `src/app/api/students/[id]/route.ts`
- Modify: `src/app/api/courses/[id]/route.ts`
- Modify: `src/components/rbac/{types,AuditLog}.tsx`
- Modify: `package.json`

**Interfaces:**
- Produces: `Action.LOGIN`, `Action.LOGOUT`, `Resource.SESSION`, nullable `AuditLog.role`.
- Produces: `writeUnauthenticatedAudit(action: Action, resource: Resource): Promise<void>`.
- Produces: `npm run test:rbac-api`, requiring the dev server at `http://localhost:3000`.

- [ ] **Step 1: Add the live API regression script and verify RED**

Assert 401/403/200 authorization, CRUD role limits, permission-map payloads, anonymous DENY persistence, and LOGIN/LOGOUT/SESSION audit semantics. Run `npm run test:rbac-api`; expect failures for missing anonymous/auth-event records.

- [ ] **Step 2: Extend the audit schema minimally**

Add LOGIN/LOGOUT actions, SESSION resource, and nullable role. Run `npx prisma db push` with `DATABASE_URL=file:./dev.db` and regenerate Prisma Client.

- [ ] **Step 3: Record authentication and anonymous denials accurately**

Use LOGIN/SESSION and LOGOUT/SESSION for auth routes. Add `writeUnauthenticatedAudit` and call it before each protected route's 401 response. Keep authorization ALLOW/DENY reasons tied to `checkPermission`.

- [ ] **Step 4: Render nullable roles and verify GREEN**

Show UNKNOWN for null audit roles. Run `npm run test:rbac-api`; expect all assertions to pass.

### Task 2: Exact policy regression and documentation

**Files:**
- Modify: `scripts/check-permissions.mjs`
- Modify: `package.json`
- Modify: `README.md`
- Modify: `scripts/readme.md`
- Modify: `src/app/api/audit/route.ts`

**Interfaces:**
- Consumes: approved policy literal from `src/lib/rbac.ts`.
- Produces: `npm run test:permissions` and `npm run test:rbac-api`.

- [ ] **Step 1: Replace broad checks with exact policy equality**

Assert the complete role/resource/action map, including Admin-only PERMISSIONS/AUDIT and denied protected-resource mutations.

- [ ] **Step 2: Correct runtime and documentation**

State Node.js 22.18+, document both test commands, describe Admin-only Matrix/Audit, and distinguish authentication events from authorization decisions.

- [ ] **Step 3: Verify policy check**

Run `npm run test:permissions`; expect the approved-policy success message.

### Task 3: Full verification and handoff

**Files:**
- No additional production files.

- [ ] **Step 1: Run targeted quality checks**

Run changed-file ESLint, source-only `tsc --noEmit`, and `npx next build`.

- [ ] **Step 2: Run both regression suites**

Run `npm run test:permissions` and `npm run test:rbac-api`; expect zero failures.

- [ ] **Step 3: Restart and verify the application**

Restart the dev server with the local SQLite override, request `/`, and confirm HTTP 200.

- [ ] **Step 4: Request final review**

Have a fresh read-only reviewer inspect the completed policy, audit semantics, tests, and documentation.
