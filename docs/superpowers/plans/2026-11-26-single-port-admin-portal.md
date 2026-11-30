# Single-Port Admin Portal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver Admin Portal, account administration, password recovery, forced password changes, Settings, and the 3D policy graph as one professional Next.js app at `http://localhost:3000`.

**Architecture:** Extend the existing Prisma-backed users, canonical permission matrix, dashboard, and audit pipeline rather than introducing a second service. Add authenticated account/recovery/settings APIs with server-side authorization and a forced-change gate, then expose them through role-aware dashboard tabs. Serve the existing Canvas graph from a localhost-only Next.js route backed by the same permission matrix, and remove the port-5000 server.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Prisma, SQLite, Node.js built-in `crypto`, browser Canvas 2D, Playwright browser checks.

**Spec:** `docs/superpowers/specs/2026-11-26-single-port-admin-portal-design.md`

## Global Constraints

- Final development and production surfaces use only `http://localhost:3000`; remove the port-5000 graph service.
- Preserve the dark security-console visual language and improve hierarchy, responsiveness, focus states, and accessibility.
- Admin and Admin2 have identical full powers; Faculty has View/Add/Edit but no Delete; Student is View-only for records.
- Only Administrators manage accounts or resolve reset requests; Faculty/Student requests target only administrators implicitly.
- UI visibility never replaces server-side authorization; missing permission combinations remain default-deny.
- New/changed passwords use Node `scrypt`; Admin-entered temporary passwords use authenticated encryption, remain valid for 24 hours and until replacement, and never appear in list/audit/graph payloads.
- A temporary password is a second valid credential until replacement; the current credential remains valid during that window so recovery cannot lock out a user.
- `src/lib/rbac.ts` remains the single policy source for UI, APIs, and graph.
- Add no runtime dependency and do not build an unrelated refactor.
- This checkout is not a Git repository; omit commit steps.

## Review Focus

- A forced-change Student who calls Students/Courses or any unrelated protected API receives `PASSWORD_CHANGE_REQUIRED` rather than data.
- A Student cannot select a recipient or read another user's recovery record or temporary password; every role can read only its own issued temporary credential.
- A Faculty/Student account list or direct account-management request returns 403 even when hidden in the UI.
- Duplicate usernames, self-deactivation, final-active-admin deactivation, duplicate active requests, inactive login, and malformed credentials fail without partial state changes.
- `/graph` and `/api/graph` accept `localhost`, `127.0.0.1`, and `::1` only, require no role login, reject non-localhost requests, and never expose hashes, ciphertext, plaintext temporary passwords, or record payloads.
- Repeated status refreshes do not repeatedly announce the same live-region message.

---

### Task 1: Account, role, and credential data foundation

**Files:**
- Modify: `prisma/schema.prisma`
- Modify: `scripts/seed.ts`
- Create: `src/lib/passwords.ts`
- Create: `src/lib/temporary-passwords.ts`
- Create: `.env.example`
- Modify: `.env`
- Create: `scripts/check-account-security.mjs`
- Modify: `package.json`

**Interfaces:**
- Produces: `hashPassword(password: string): Promise<string>`.
- Produces: `verifyPassword(password: string, stored: string): Promise<{ valid: boolean; needsRehash: boolean }>`.
- Produces: `encryptTemporaryPassword(value: string): string`, `decryptTemporaryPassword(value: string): string`.
- Produces: Prisma `User.status`, `User.mustChangePassword`, `User.temporaryPasswordHash`, `User.temporaryPasswordCiphertext`, `User.temporaryPasswordExpiresAt`, `PasswordRequest`, `Role.FACULTY`, `AccountStatus`, `PasswordRequestStatus`, and `PasswordRequestSource`.

- [ ] **Step 1: Write failing credential and schema assertions**

Create `scripts/check-account-security.mjs`. Assert scrypt hashes are salted and verify correctly, wrong passwords fail, legacy SHA-256 credentials verify with `needsRehash: true`, temporary passwords round-trip through authenticated encryption, tampering fails, username normalization/validation is exact, password length/replacement rules are exact, and the Prisma schema exposes Faculty/account-status/password-request fields.

- [ ] **Step 2: Run the security check and verify RED**

Run: `npm run test:account-security`
Expected: FAIL because the credential helpers and schema fields do not exist.

- [ ] **Step 3: Extend Prisma minimally**

Rename stored `TEACHER` to `FACULTY` while preserving existing data; add `AccountStatus`, `PasswordRequestStatus` (`PENDING`, `TEMP_PASSWORD_ISSUED`, `COMPLETED`, `REJECTED`, `EXPIRED`), `PasswordRequestSource`, user status/must-change/temporary-credential fields, and a password-request relation with requester/resolver relations. Keep deletion unavailable. Generate a random `APP_ENCRYPTION_KEY` in local `.env`; add safe placeholders to `.env.example`.

- [ ] **Step 4: Implement password and temporary-password helpers**

Use `crypto.scrypt` with random salts and constant-time comparison. Verify legacy SHA-256 once and request rehash on successful login. Use AES-256-GCM with `APP_ENCRYPTION_KEY` for recoverable temporary passwords; throw a clear configuration error when the key is missing or malformed.

- [ ] **Step 5: Seed the four confirmed accounts**

Upsert `admin/admin123`, `admin2/admin321`, `faculty/faculty123`, and `student/student123`, convert stored Teacher roles and historical audit roles to Faculty, deactivate a legacy `teacher` account without deleting it, use the new password format, exempt seeded accounts from forced change, and preserve existing Student/Course seed data.

- [ ] **Step 6: Push the schema and verify GREEN**

Run: `npm run db:push && npm run db:generate && npm run test:account-security`
Expected: schema push succeeds and all credential assertions pass.

### Task 2: Canonical permissions, audit events, and forced-change enforcement

**Files:**
- Modify: `src/lib/rbac.ts`
- Modify: `src/lib/audit.ts`
- Modify: `src/lib/session.ts`
- Modify: `src/lib/auth.ts`
- Modify: `src/app/api/auth/login/route.ts`
- Modify: `src/app/api/auth/me/route.ts`
- Modify: `scripts/check-permissions.mjs`
- Modify: `scripts/check-rbac-api.mjs`

**Interfaces:**
- Produces: matrix resources `STUDENTS`, `COURSES`, `PERMISSIONS`, `AUDIT`, `ACCOUNTS`, `PASSWORD_REQUESTS`, `SETTINGS` with actions `VIEW`, `ADD`, `EDIT`, `DELETE`.
- Produces: Admin permissions on all record resources plus View Accounts, Add/Edit Accounts, View/Edit Password Requests, and View/Edit Settings.
- Produces: Faculty View/Add/Edit Students/Courses, Add own Password Requests, and View/Edit Settings only.
- Produces: Student View Students/Courses/Password Requests, Add Password Requests, and View/Edit Settings.
- Produces: authenticated routes reject `mustChangePassword` users with `403` and code `PASSWORD_CHANGE_REQUIRED` except permitted Settings operations.

- [ ] **Step 1: Extend exact policy assertions**

Update `scripts/check-permissions.mjs` for the complete 84-cell matrix, Faculty naming, exactly 32 allowed cells, and default-deny coverage. Update the live API script for inactive login, legacy rehash, and forced-change denial.

- [ ] **Step 2: Run policy checks and verify RED**

Run: `npm run test:permissions`
Expected: FAIL because the new resources/actions and Faculty role are absent.

- [ ] **Step 3: Implement one canonical matrix**

Extend `PERMISSIONS_MATRIX` without duplicating policy in components or routes. Derive role permissions and graph cells from this matrix.

- [ ] **Step 4: Extend audit resources and safe account events**

Add `ACCOUNTS`, `PASSWORD_REQUESTS`, and `SETTINGS` audit resources. Record account create/status/reset, request create/issue/reject/complete, and password change without credential metadata.

- [ ] **Step 5: Enforce active status and the forced-change gate**

Reject inactive users at login. Resolve `mustChangePassword` from the database on every request. In the shared authorization path, allow only Settings View/Edit for forced-change users and return the distinct error code.

- [ ] **Step 6: Verify policy GREEN**

Run: `npm run test:permissions`
Expected: the complete matrix matches the approved policy.

### Task 3: Account, reset-request, and Settings APIs

**Files:**
- Create: `src/app/api/accounts/route.ts`
- Create: `src/app/api/accounts/[id]/route.ts`
- Create: `src/app/api/accounts/[id]/reset-password/route.ts`
- Create: `src/app/api/password-requests/route.ts`
- Create: `src/app/api/password-requests/[id]/generate-password/route.ts`
- Create: `src/app/api/password-requests/[id]/reject/route.ts`
- Create: `src/app/api/settings/route.ts`
- Create: `src/app/api/settings/password/route.ts`
- Modify: `src/components/rbac/api.ts`
- Modify: `scripts/check-rbac-api.mjs`

**Interfaces:**
- Consumes: canonical permission checks, `hashPassword`, `verifyPassword`, temporary-password helpers, and Prisma models.
- Produces: account list/create, account status, direct reset, request list/create, issue/reject, own Settings, and own password-change APIs.
- Produces: account/request responses that never include `passwordHash`, temporary ciphertext, or encryption material.

- [ ] **Step 1: Write failing live API assertions**

Cover Admin and Admin2 list/create/status/reset; Faculty/Student 403s; duplicate username; self/last-admin deactivation; inactive login; Student own-request creation with ignored/absent recipient; Admin issue/reject; target-only temporary-password delivery; temporary login; forced-change bypass denial; own password change; wrong current password; weak/mismatched new password; request-state transitions/expiry; and secret-free list/audit responses.

- [ ] **Step 2: Run the live API suite and verify RED**

Run against the local dev server: `npm run test:rbac-api`
Expected: FAIL on missing account/request/settings endpoints.

- [ ] **Step 3: Implement account administration APIs**

Normalize usernames, validate display name/role/password, hash initial credentials, enforce uniqueness and last/self-admin rules, set status, and audit successful mutations.

- [ ] **Step 4: Implement reset-request APIs**

Faculty and Students may create only their own request and only when no active request exists. Administrators list all requests, validate and issue an Admin-entered temporary password, reject only pending requests, and audit without revealing the temporary value. Issued temporary credentials are valid for 24 hours and as a second credential until the target replaces the password; expiry is resolved lazily.

- [ ] **Step 5: Implement Settings and password-change APIs**

Return only the authenticated user's profile, own request history, forced-change state, and temporary plaintext when that user owns an unexpired issued recovery. Verify current or temporary credential, validate new/confirmed values, rehash, clear temporary hash/ciphertext/expiry, complete the active request, clear `mustChangePassword`, and audit the change.

- [ ] **Step 6: Verify API GREEN**

Run: `npm run test:rbac-api`
Expected: `FAILURES=0` with all new authorization and recovery assertions passing.

### Task 4: Professional Admin Portal, Accounts, Requests, and Settings UI

**Files:**
- Modify: `src/components/rbac/Dashboard.tsx`
- Modify: `src/components/rbac/types.ts`
- Create: `src/components/rbac/AdminPortal.tsx`
- Create: `src/components/rbac/AdminAccounts.tsx`
- Create: `src/components/rbac/PasswordRequests.tsx`
- Create: `src/components/rbac/Settings.tsx`
- Modify: `src/app/page.tsx`
- Modify: `src/components/rbac/api.ts`
- Modify: `scripts/check-rbac-client.mjs`
- Create: `scripts/check-account-flows.py`

**Interfaces:**
- Consumes: role permissions from the Server Component and account/request/settings APIs.
- Produces: Admin Portal, Admin Accounts, Password Requests, and Settings tabs with role-aware visibility and forced-change-only rendering.

- [ ] **Step 1: Write failing browser-flow assertions**

Use Playwright against `http://localhost:3000`: verify rendered DOM—not only HTTP status—contains Admin Portal for Admin, omits it for Faculty/Student, and exposes `/graph`; Admin creates/deactivates an account; Faculty and Student request reset; Admin enters a temporary password and issues/rejects; each target sees only its temporary password; forced users cannot navigate to records; every role changes its own password.

- [ ] **Step 2: Run browser flows and verify RED**

Run: `python scripts/check-account-flows.py`
Expected: FAIL because the production tabs and APIs do not exist.

- [ ] **Step 3: Implement role-aware dashboard navigation**

Add Admin Portal, Admin Accounts, Password Requests, and Settings without exposing admin-only tabs to other roles. Link `/graph`. When `mustChangePassword` is true, render only the forced Settings workflow.

- [ ] **Step 4: Implement Admin Portal and account management**

Show live role/pending counts, operational links, owner duties, create form, status actions, and reset action. Never display credential or ciphertext fields.

- [ ] **Step 5: Implement request handling and Settings**

Show pending/history and issue/reject controls for Admin. Show own request state, temporary password, and password form to every role; Faculty and Students can submit a self-targeted request. Use concise `aria-live` feedback and do not repeat identical announcements.

- [ ] **Step 6: Verify browser flows GREEN**

Run: `python scripts/check-account-flows.py`
Expected: all role and recovery flows pass.

### Task 5: Move the graph to localhost-only `/graph`

**Files:**
- Create: `src/lib/graph.ts`
- Create: `src/lib/local-only.ts`
- Create: `src/app/graph/route.ts`
- Create: `src/app/api/graph/route.ts`
- Create: `src/app/graph/rbac-3d.html`
- Delete: `public/rbac-3d.html`
- Delete: `scripts/rbac-graph-server.ts`
- Modify: `scripts/check-rbac-graph.ts`
- Modify: `scripts/check-rbac-api.mjs`

**Interfaces:**
- Produces: `getGraphPayload(): Promise<GraphPayload>` from the canonical matrix and safe audit fields.
- Produces: `isLocalhostRequest(request: Request): boolean` shared by `/graph` and `/api/graph`.
- Produces: `GET /graph` and `GET /api/graph` on port 3000 only.

- [ ] **Step 1: Write failing graph-route assertions**

Assert the 84-cell exact matrix, localhost/127.0.0.1/::1 acceptance, non-localhost Host and forwarded-address rejection for both routes, safe audit fields, no secret fields, canvas output, keyboard-readable policy markup, reduced-motion support, and no server listening on port 5000.

- [ ] **Step 2: Run graph checks and verify RED**

Run: `npm run test:graph`
Expected: FAIL because `/graph` and `/api/graph` do not exist on port 3000.

- [ ] **Step 3: Implement same-origin graph routes**

Move the graph document under the Next.js app, serve it through the localhost-only route, and expose only canonical policy plus safe audit fields through the protected data route.

- [ ] **Step 4: Generalize and improve the graph**

Render all role/resource/action cells from policy, retain filters/orbit/zoom/audit pulses/reduced motion, and add a semantic keyboard-readable policy table with an accessible label.

- [ ] **Step 5: Verify graph GREEN**

Run: `npm run test:graph`
Expected: exact policy, privacy, accessibility, localhost binding, and single-port assertions pass.

### Task 6: Remove the second service, document, and fully verify

**Files:**
- Modify: `package.json`
- Delete: `scripts/run-dev.mjs`
- Modify: `scripts/check-rbac-dev.mjs`
- Modify: `README.md`
- Modify: `scripts/readme.md`

**Interfaces:**
- Produces: `npm run dev` starting only Next.js on port 3000.
- Produces: `npm run test:dev` proving one service starts and port 5000 remains unused.

- [ ] **Step 1: Replace the launcher and graph commands**

Set `dev` to `next dev -p 3000`; remove `graph`; keep one single-port smoke test; retain `build`, `start`, lint, seed, and regression commands.

- [ ] **Step 2: Update documentation**

Document Admin/Admin2/Faculty/Student credentials, Admin Portal duties, account/reset workflows, forced change, `/graph`, exact commands, localhost-only graph behavior, and the removed port 5000 service.

- [ ] **Step 3: Run all quality and regression checks**

Run: `npm run lint`, `npx tsc --noEmit`, `npm run test:permissions`, `npm run test:account-security`, `npm run test:rbac-api`, `npm run test:client`, `npm run test:graph`, `npm run test:dev`, and `python scripts/check-account-flows.py`.
Expected: zero failures.

- [ ] **Step 4: Run production build and live checks**

Run: `npm run build`, then start the production app on port 3000 and verify `/`, `/graph`, `/api/graph`, login, forced reset, account management, and password change. Confirm no listener on port 5000.

- [ ] **Step 5: Request final independent review**

Have a fresh read-only reviewer inspect authorization, credential handling, UI role boundaries, graph privacy/accessibility, and documentation against the spec.
