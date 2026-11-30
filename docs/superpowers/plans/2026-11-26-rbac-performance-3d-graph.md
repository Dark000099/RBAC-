# RBAC Performance and 3D Graph Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Remove the stuck initialization screen, reduce startup work, and add an understandable animated 3D RBAC policy graph at `http://localhost:5000`.

**Architecture:** Resolve the session in the Next.js Server Component so the first HTML already contains the login form or dashboard; client components refresh the route after login/logout instead of fetching session state on mount. A dependency-free Node visualization server imports the existing permissions matrix, reads safe recent audit fields from SQLite, and serves a native-canvas 3D graph on port 5000, keeping one policy source of truth and making real authorization decisions move through the graph.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Prisma, SQLite, Node.js built-in HTTP server, browser Canvas 2D.

**Spec:** Assignment screenshot in the user request; `README.md`; `src/lib/rbac.ts`.

## Global Constraints

- Preserve the existing dark security-console UI and RBAC policy.
- Admin: View/Add/Edit/Delete Students and Courses; View Matrix and Audit.
- Teacher: View/Add/Edit Students and Courses; no Delete, Matrix, or Audit.
- Student: View Students and Courses only; no Matrix or Audit.
- Authorization remains server-side and default-deny.
- The 3D graph reads the same `PERMISSIONS_MATRIX`; no copied policy literal.
- Add no runtime dependency.
- Visualization binds to `127.0.0.1:5000` by default.
- This checkout is not a Git repository; omit commit steps.

## Review Focus

- Anonymous and authenticated root requests render useful content without an initialization wait.
- Login and logout refresh the server-rendered session without losing the current UI style.
- The graph reports the exact approved matrix and handles an empty or failed policy response.
- Reduced-motion users receive a static, readable graph.
- The graph server binds only to localhost and exposes policy plus safe audit fields, never passwords or record payloads.

---

### Task 1: Server-rendered startup and LAN development access

**Files:**
- Modify: `next.config.ts`
- Modify: `scripts/check-rbac-api.mjs`
- Create: `scripts/check-rbac-client.mjs`
- Modify: `src/app/page.tsx`
- Modify: `src/components/rbac/LoginCard.tsx`
- Modify: `src/components/rbac/Dashboard.tsx`
- Modify: `src/components/rbac/api.ts`

**Interfaces:**
- Consumes: `getCurrentUser(): Promise<User | null>` and `PERMISSIONS_MATRIX`.
- Produces: anonymous root HTML containing the sign-in form; authenticated root HTML containing the signed-in user.

- [x] **Step 1: Allow the LAN development origin**

Add `allowedDevOrigins: ["192.168.248.1"]` to `next.config.ts`, then restart Next.js so LAN HMR and dev assets are accepted.

- [x] **Step 2: Add failing startup assertions**

Extend the live API check with a text response helper. Assert anonymous `/` returns 200, does not contain `initializing rbac simulator`, and contains `Sign in`; assert authenticated `/` returns 200, does not contain the initializer, and contains `Alice Administrator`.

- [x] **Step 3: Run the live API check and verify RED**

Run: `RBAC_BASE_URL=http://localhost:3100 npm run test:rbac-api`
Expected: startup assertions fail because the current Client Component SSR emits the initializer.

- [x] **Step 4: Resolve the session in the Server Component**

Convert `src/app/page.tsx` to an async Server Component. Read the current user, map the database user to the existing UI `User` shape with `PERMISSIONS_MATRIX[user.role]`, and render `LoginCard` or `Dashboard` directly. Remove the mounting session fetch and initializer state.

- [x] **Step 5: Refresh after authentication changes**

Use `useRouter().refresh()` after successful login and logout. Remove the now-unused `onLogin` and `onLogout` props while keeping all visible UI unchanged.

- [x] **Step 6: Run the live API check and verify GREEN**

Run: `RBAC_BASE_URL=http://localhost:3100 npm run test:rbac-api`
Expected: every assertion passes, including both startup assertions.

### Task 2: Animated 3D RBAC graph on port 5000

**Files:**
- Create: `scripts/rbac-graph-server.ts`
- Create: `scripts/check-rbac-graph.ts`
- Create: `public/rbac-3d.html`
- Modify: `package.json`
- Modify: `README.md`

**Interfaces:**
- Consumes: `PERMISSIONS_MATRIX` from `src/lib/rbac.ts` and safe fields from `AuditLog`.
- Produces: `GET /` HTML, `GET /api/graph` policy/audit JSON, `npm run graph`, and `npm run test:graph`.

- [x] **Step 1: Add failing graph-server assertions**

Create `scripts/check-rbac-graph.ts`. Start the exported graph server on an ephemeral port, assert `/api/graph` returns the exact approved role/resource/action policy plus safe recent audit fields without `passwordHash`, and assert `/` returns HTML containing a canvas element.

- [x] **Step 2: Run the graph test and verify RED**

Run: `npm run test:graph`
Expected: FAIL because `scripts/rbac-graph-server.ts` does not exist.

- [x] **Step 3: Implement the dependency-free graph server**

Create `scripts/rbac-graph-server.ts` with exported `createGraphServer()` and `getGraphPayload()`. Import `PERMISSIONS_MATRIX`, query only the newest 100 safe audit fields, serve `public/rbac-3d.html` and `/api/graph`, and listen on `127.0.0.1:5000` only when run directly.

- [x] **Step 4: Implement the moving 3D graph**

Create `public/rbac-3d.html` using native Canvas 2D. Draw 48 role/resource/action permission cells as a 3D lattice; connect allowed role → cell → resource/action paths; animate camera rotation and move recent ALLOW/DENY audit pulses along matching paths; provide role filters, drag/zoom, readable labels, recent-event text, and a reduced-motion fallback. Load data only from `/api/graph`.

- [x] **Step 5: Add commands and documentation**

Add `graph` and `test:graph` scripts to `package.json`. Document startup, URL, controls, policy source, audit behavior, and the localhost-only bind in `README.md`.

- [x] **Step 6: Run the graph test and verify GREEN**

Run: `npm run test:graph`
Expected: PASS for exact policy payload, safe audit fields, and HTML delivery.

### Task 3: Full verification and handoff

**Files:**
- No additional production files.

- [x] **Step 1: Run targeted quality checks**

Run: `npm run lint`, `npx tsc --noEmit`, and `npm run build`.
Expected: zero errors.

- [x] **Step 2: Run all regression suites**

Run: `npm run test:permissions`, `npm run test:graph`, and `RBAC_BASE_URL=http://localhost:3100 npm run test:rbac-api`.
Expected: zero failures.

- [x] **Step 3: Verify both live surfaces**

Start Next.js on port 3100 and the graph server on port 5000. Request `/`, `/api/auth/me`, and `http://localhost:5000/policy`; confirm HTTP 200 and no initializer text in root HTML.

- [ ] **Step 4: Request final review**

Have a fresh read-only reviewer inspect startup behavior, policy enforcement, graph semantics, accessibility, and documentation.
