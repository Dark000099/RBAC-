# Audit Log Completeness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The audit log records every meaningful UI interaction (who clicked what, where) alongside the existing security trail, and becomes filterable and pageable so an admin can find any event.

**Architecture:** One new `Action.CLICK` enum value stores click events in the existing `AuditLog` table — no new table, no new column. A single delegated `document` click listener mounted once in `Dashboard` turns clicks into `{label, resource}` pairs, decided by a pure module that is unit-testable without a DOM, and POSTs them to a new `POST /api/audit/ui` route that writes the row using the session identity. `GET /api/audit` gains server-side filters (`q`, `user`, `action`, `resource`, `verdict`, `offset`) so the stat cards always describe the visible rows.

**Tech Stack:** Next.js 16 App Router (route handlers), React 19, Prisma 6 + SQLite, Tailwind + shadcn/ui, node assert scripts (no test framework in this repo).

**Spec:** `docs/superpowers/specs/2026-11-30-audit-log-completeness-design.md`

## Global Constraints

- This directory is **not a git repository**. There are no commit steps; each task ends with the verification commands that prove it.
- No new dependency. No test framework. Tests are node `assert` scripts under `scripts/`, matching `scripts/check-rbac-client.mjs`.
- `ALL_ACTIONS` in `src/lib/rbac.ts` stays exactly `VIEW, ADD, EDIT, DELETE`. The 84-cell matrix, `scripts/check-permissions.mjs`, and `scripts/check-rbac-graph.ts` must keep passing.
- Click rows: `action = CLICK`, `verdict = ALLOW`, `resourceId = null`, reason exactly `UI — clicked "<label>"` (em dash, straight double quotes).
- Server-side routes must derive the actor from the session, never from the request body.
- `POST /api/audit/ui` requires a session but must **not** require the `AUDIT` permission — students and faculty click buttons too.
- Client components must not import Prisma runtime values (`Resource`, `Action`) — they only exist in the browser bundle as erased types. Use string literals in client code.
- The live integration checks need the dev server: `npm run dev` on port 3000.
- Before any schema change: copy `prisma/dev.db` to `prisma/dev.db.bak` and record the `AuditLog` row count.

## Review Focus

Failures a user would notice, each pinned to a task:

1. A student's click is recorded even though the student cannot read the log — Task 3.
2. A forged or unauthenticated click POST is rejected and leaves exactly one denial row, never a stored click — Task 3.
3. The log does not flood: opening the graph page records one row, while its 5-second data poll records none — Task 7.
4. A click label containing newlines or 200 characters cannot break the log table or the stored row — Task 2 and Task 3.
5. Filter counts match the rows on screen, and an unknown filter value is rejected instead of silently ignored — Task 5.
6. The audit log's own 3-second poll writes no rows, and loading older history is not undone by a new event — Task 6.

---

### Task 1: `Action.CLICK` — schema, labels, database

**Files:**
- Modify: `prisma/schema.prisma` (the `Action` enum)
- Modify: `src/lib/rbac.ts` (`ACTION_LABELS`)

**Interfaces:**
- Produces: `Action.CLICK` in the Prisma client, and `ACTION_LABELS.CLICK === "Click"` for every task that renders or filters on an action.

- [ ] **Step 1: Back up the database and record the row count**

```powershell
Copy-Item prisma/dev.db prisma/dev.db.bak -Force
node --input-type=module -e "import {PrismaClient} from '@prisma/client'; const db=new PrismaClient(); console.log('AUDIT_ROWS=' + await db.auditLog.count()); await db.$disconnect();"
```

Expected: prints `AUDIT_ROWS=<n>`. Write that number down — step 6 compares against it.

- [ ] **Step 2: Add `CLICK` to the `Action` enum in `prisma/schema.prisma`**

Add one line to the `Action` enum, leaving `LOGIN` and `LOGOUT` in place:

```prisma
enum Action {
  VIEW
  ADD
  EDIT
  DELETE
  LOGIN
  LOGOUT
  CLICK
}
```

- [ ] **Step 3: Add the label in `src/lib/rbac.ts`**

In `ACTION_LABELS`, add `CLICK: "Click",` after the `LOGOUT` entry. The record is typed `Record<Action, string>`, so this line is required for `npx tsc --noEmit` to pass. Do not touch `ALL_ACTIONS`.

- [ ] **Step 4: Apply the schema and regenerate the client**

```powershell
npm run db:push
npm run db:generate
```

Expected: `db push` reports the schema is in sync (or applies the enum change); `db:generate` succeeds.

- [ ] **Step 5: Confirm the matrix is untouched**

```powershell
npm run test:permissions
```

Expected: `Role permissions match the approved 84-cell policy.`

- [ ] **Step 6: Confirm no audit rows were lost**

```powershell
node --input-type=module -e "import {PrismaClient} from '@prisma/client'; const db=new PrismaClient(); console.log('AUDIT_ROWS=' + await db.auditLog.count()); await db.$disconnect();"
```

Expected: the same number as step 1. If the count dropped, stop: restore with `Copy-Item prisma/dev.db.bak prisma/dev.db -Force`, report the loss, and leave the enum change unmigrated for the human partner to decide.

- [ ] **Step 7: Typecheck**

```powershell
npx tsc --noEmit
```

Expected: no errors.

---

### Task 2: Pure click-decision module and its check

**Files:**
- Create: `src/lib/click-audit.ts`
- Create: `scripts/check-click-audit.mjs`
- Modify: `package.json` (add the `test:click-audit` script)

**Interfaces:**
- Produces:
  - `type ResourceName = "STUDENTS" | "COURSES" | "PERMISSIONS" | "AUDIT" | "ACCOUNTS" | "PASSWORD_REQUESTS" | "SETTINGS" | "SESSION"`
  - `type ClickDescriptor = { kind: "control" | "option"; label: string } | { kind: "field" | "dismiss" | "text" }`
  - `TAB_RESOURCES: Record<string, ResourceName>`
  - `sanitizeLabel(raw: string): string`
  - `decideClick(descriptor: ClickDescriptor, tab: string): { label: string; resource: ResourceName } | null`
- Consumed by: Task 3 (server re-sanitizes the label), Task 4 (the DOM adapter), Task 5 (nothing).

- [ ] **Step 1: Write the failing check**

Create `scripts/check-click-audit.mjs`:

```js
import assert from "node:assert/strict";
import { decideClick, sanitizeLabel, TAB_RESOURCES } from "../src/lib/click-audit.ts";

assert.equal(sanitizeLabel("  Add   student \n"), "Add student");
assert.equal(sanitizeLabel("x".repeat(200)).length, 80);
assert.equal(sanitizeLabel("a\r\nb"), "a b");

assert.equal(decideClick({ kind: "field", label: "Add student" }, "students"), null);
assert.equal(decideClick({ kind: "dismiss", label: "Close" }, "students"), null);
assert.equal(decideClick({ kind: "text", label: "Add student" }, "students"), null);
assert.equal(decideClick({ kind: "control", label: "" }, "students"), null);
assert.equal(decideClick({ kind: "control", label: "Cancel" }, "students"), null);
assert.equal(decideClick({ kind: "control", label: "Cancel reset" }, "accounts"), null);
assert.equal(decideClick({ kind: "control", label: "Close" }, "settings"), null);
assert.equal(decideClick({ kind: "control", label: "×" }, "settings"), null);
assert.equal(decideClick({ kind: "control", label: "Sign out" }, "portal"), null);

assert.deepEqual(decideClick({ kind: "control", label: "Add student" }, "students"), {
  label: "Add student",
  resource: "STUDENTS",
});
assert.deepEqual(decideClick({ kind: "option", label: "Student Records" }, "audit"), {
  label: "Student Records",
  resource: "AUDIT",
});
assert.deepEqual(decideClick({ kind: "control", label: "Open 3D Policy Graph" }, "portal"), {
  label: "Open 3D Policy Graph",
  resource: "PERMISSIONS",
});
assert.equal(TAB_RESOURCES["password-requests"], "PASSWORD_REQUESTS");

console.log("Click decisions classify and label UI events.");
```

Add to `package.json` scripts:

```json
"test:click-audit": "node --disable-warning=MODULE_TYPELESS_TYPE_PACKAGE_JSON scripts/check-click-audit.mjs"
```

- [ ] **Step 2: Run the check to verify it fails**

```powershell
npm run test:click-audit
```

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/lib/click-audit.ts`.

- [ ] **Step 3: Implement `src/lib/click-audit.ts`**

```ts
// src/lib/click-audit.ts
// Pure rules for deciding whether a UI click becomes an audit event.
// No React, no DOM: the client adapter and the API route both use this.

export type ResourceName =
  | "STUDENTS"
  | "COURSES"
  | "PERMISSIONS"
  | "AUDIT"
  | "ACCOUNTS"
  | "PASSWORD_REQUESTS"
  | "SETTINGS"
  | "SESSION";

export type ClickDescriptor =
  | { kind: "control"; label: string }
  | { kind: "option"; label: string }
  | { kind: "field" }
  | { kind: "dismiss" }
  | { kind: "text" };

export const TAB_RESOURCES: Record<string, ResourceName> = {
  portal: "ACCOUNTS",
  students: "STUDENTS",
  courses: "COURSES",
  matrix: "PERMISSIONS",
  audit: "AUDIT",
  accounts: "ACCOUNTS",
  "password-requests": "PASSWORD_REQUESTS",
  settings: "SETTINGS",
};

/** One line, no control characters, at most 80 characters. */
export function sanitizeLabel(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export function decideClick(
  descriptor: ClickDescriptor,
  tab: string,
): { label: string; resource: ResourceName } | null {
  if (descriptor.kind !== "control" && descriptor.kind !== "option") return null;

  const label = sanitizeLabel(descriptor.label);
  if (!label) return null;
  if (/^(cancel|close|dismiss)/i.test(label) || label === "×") return null;
  if (/^(sign out|log out|logout)$/i.test(label)) return null;

  const resource = /graph/i.test(label)
    ? "PERMISSIONS"
    : TAB_RESOURCES[tab] ?? "SESSION";

  return { label, resource };
}
```

- [ ] **Step 4: Run the check to verify it passes**

```powershell
npm run test:click-audit
```

Expected: `Click decisions classify and label UI events.`

- [ ] **Step 5: Typecheck**

```powershell
npx tsc --noEmit
```

Expected: no errors.

---

### Task 3: `POST /api/audit/ui` — the click event route

**Files:**
- Create: `src/app/api/audit/ui/route.ts`
- Modify: `scripts/check-rbac-api.mjs`

**Interfaces:**
- Consumes: `sanitizeLabel` from `src/lib/click-audit.ts`; `writeAudit`, `writeUnauthenticatedAudit` from `src/lib/audit.ts`; `getCurrentUser` from `src/lib/session.ts`.
- Produces: `POST /api/audit/ui` accepting `{ label: string, resource: string }` and returning `{ ok: true }` on success, 401 unauthenticated, 400 invalid input.

- [ ] **Step 1: Write the failing assertions in `scripts/check-rbac-api.mjs`**

Add to the `anonymousCases` array:

```js
{ method: "POST", path: "/api/audit/ui", action: "CLICK", resource: "AUDIT", body: { label: "Add student", resource: "STUDENTS" } },
```

The loop that runs those cases must forward the body — change it to:

```js
for (const testCase of anonymousCases) {
  const response = await request(testCase.path, { method: testCase.method, body: testCase.body });
  expect(`anonymous ${testCase.method} ${testCase.path}`, response.status, 401);
}
```

Add `"CLICK:AUDIT": 1` to the `anonymous denial coverage` map.

After the existing audit assertions (around the `audit stats` block), add:

```js
const clickResponse = await request("/api/audit/ui", {
  method: "POST",
  cookie: student,
  body: { label: "Add student", resource: "STUDENTS" },
});
expect("student click accepted", clickResponse.status, 200);

const clickLog = findLog(logs, (log) =>
  log.action === "CLICK" && log.resource === "STUDENTS" && log.username === "student");
expect("click action", clickLog?.action, "CLICK");
expect("click verdict", clickLog?.verdict, "ALLOW");
expect("click role", clickLog?.role, "STUDENT");
expect("click reason", clickLog?.reason, 'UI — clicked "Add student"');
expect("click has no resource id", clickLog?.resourceId, null);

expect("click with unknown resource rejected",
  (await request("/api/audit/ui", { method: "POST", cookie: student, body: { label: "Add", resource: "BOGUS" } })).status, 400);
expect("click with empty label rejected",
  (await request("/api/audit/ui", { method: "POST", cookie: student, body: { label: "   ", resource: "STUDENTS" } })).status, 400);
expect("click without a body rejected",
  (await request("/api/audit/ui", { method: "POST", cookie: student })).status, 400);

await request("/api/audit/ui", { method: "POST", cookie: admin, body: { label: "y".repeat(200), resource: "AUDIT" } });
const longLabel = findLog(logs, (log) => log.action === "CLICK" && log.username === "admin" && log.resource === "AUDIT");
expect("long click label truncated", longLabel?.reason?.includes("y".repeat(80)), true);
expect("long click label not longer than 80", (longLabel?.reason ?? "").length <= 80 + 'UI — clicked ""'.length, true);
```

Note: `logs` in that script is the baseline-filtered list built near the end of the file. Place these assertions **immediately after that `logs` list is built** — the list is computed after every request in the run, so the new click rows are already in it. The click POSTs themselves stay where the other API calls are, earlier in the script.

- [ ] **Step 2: Run the check to verify it fails**

Start the server first (`npm run dev`, background), then:

```powershell
npm run test:rbac-api
```

Expected: FAIL on `student click accepted` (the route returns 404) and on `anonymous POST /api/audit/ui` (also 404).

- [ ] **Step 3: Implement `src/app/api/audit/ui/route.ts`**

```ts
// /api/audit/ui — records a meaningful UI interaction performed by the session user.
import { NextRequest, NextResponse } from "next/server";
import { Action, Resource } from "@prisma/client";
import { getCurrentUser } from "@/lib/session";
import { writeAudit, writeUnauthenticatedAudit } from "@/lib/audit";
import { sanitizeLabel } from "@/lib/click-audit";

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    await writeUnauthenticatedAudit(Action.CLICK, Resource.AUDIT);
    return NextResponse.json({ ok: false, error: "Not authenticated." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const label = typeof body?.label === "string" ? sanitizeLabel(body.label) : "";
  const resource = typeof body?.resource === "string" ? body.resource : "";

  if (!label) {
    return NextResponse.json({ ok: false, error: "A click label is required." }, { status: 400 });
  }
  if (!Object.values(Resource).includes(resource as Resource)) {
    return NextResponse.json({ ok: false, error: "Unknown resource." }, { status: 400 });
  }

  await writeAudit({
    userId: user.id,
    username: user.username,
    role: user.role,
    action: Action.CLICK,
    resource: resource as Resource,
    verdict: "ALLOW",
    reason: `UI — clicked "${label}"`,
  });

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 4: Run the check to verify it passes**

```powershell
npm run test:rbac-api
```

Expected: every line reports `PASS` (the script exits non-zero if any assertion fails).

- [ ] **Step 5: Typecheck and lint**

```powershell
npx tsc --noEmit
npm run lint
```

Expected: no errors.

---

### Task 4: The client click tracker

**Files:**
- Create: `src/hooks/use-click-audit.ts`
- Modify: `src/components/rbac/Dashboard.tsx`

**Interfaces:**
- Consumes: `decideClick`, `ClickDescriptor` from `src/lib/click-audit.ts`.
- Produces: `useClickAudit(getTab: () => string): void` — mounts one delegated listener; posts `{label, resource}` to `/api/audit/ui`.

- [ ] **Step 1: Implement `src/hooks/use-click-audit.ts`**

```ts
"use client";

import { useEffect, useRef } from "react";
import { decideClick, type ClickDescriptor } from "@/lib/click-audit";

const FIELD = "input, textarea, select, [contenteditable='true']";
const CONTROL =
  "button, a[href], [role='tab'], [role='checkbox'], [role='switch'], [role='option']";

function describe(target: EventTarget | null): ClickDescriptor | null {
  if (!(target instanceof Element)) return null;
  if (target.closest(FIELD)) return { kind: "field" };
  if (target.closest("[data-slot='dialog-close']")) return { kind: "dismiss" };

  const element = target.closest(CONTROL);
  if (!element) return { kind: "text" };

  const role = element.getAttribute("role");
  if (role === "combobox") return { kind: "text" };

  const label =
    element.getAttribute("aria-label") ||
    element.getAttribute("title") ||
    element.textContent ||
    "";

  return { kind: role === "option" ? "option" : "control", label };
}

export function useClickAudit(getTab: () => string) {
  const tabRef = useRef(getTab());
  tabRef.current = getTab();

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const descriptor = describe(event.target);
      if (!descriptor) return;
      const decision = decideClick(descriptor, tabRef.current());
      if (!decision) return;
      void fetch("/api/audit/ui", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(decision),
        keepalive: true,
      }).catch(() => {});
    };

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
}
```

- [ ] **Step 2: Mount the hook in `src/components/rbac/Dashboard.tsx`**

Import `useClickAudit` from `@/hooks/use-click-audit` and call it directly after the `tab` state declaration:

```tsx
const [tab, setTab] = useState(
  user.mustChangePassword ? "settings" : user.role === "ADMIN" ? "portal" : "students",
);
useClickAudit(() => tab);
```

- [ ] **Step 3: Give the header graph link an explicit label**

The link renders two responsive spans, so its `textContent` is `3D Policy GraphGraph`. Add `aria-label="Open 3D policy graph"` to the anchor in the header:

```tsx
<Button variant="ghost" size="sm" asChild>
  <a href="/graph" aria-label="Open 3D policy graph">
```

- [ ] **Step 4: Verify the types and lint**

```powershell
npx tsc --noEmit
npm run lint
```

Expected: no errors.

- [ ] **Step 5: Verify the behaviour in the running app**

With `npm run dev` running: sign in as `student`, switch between the Students and Courses tabs, then query the audit log as admin:

```powershell
node --input-type=module -e "const r = await fetch('http://localhost:3000/api/audit?action=CLICK', {headers:{cookie:'rbac_session_uid=ADMIN_ID'}}); const d = await r.json(); console.log(d.logs?.slice(0,5).map(l => l.username + ' ' + l.reason).join('\n'));"
```

Expected: rows whose reason starts with `UI — clicked`, including the student's tab switch. A click on "Add student" in the Students tab is recorded as `resource: "STUDENTS"`; the graph link is recorded as `resource: "PERMISSIONS"`.

---

### Task 5: Server-side filters on `GET /api/audit`

**Files:**
- Modify: `src/app/api/audit/route.ts`
- Modify: `src/components/rbac/api.ts`
- Modify: `scripts/check-rbac-api.mjs`

**Interfaces:**
- Consumes: nothing new.
- Produces: `GET /api/audit` accepts `limit`, `offset`, `q`, `user`, `action`, `resource`, `verdict`. `action` accepts `ALL` (default), a single action, or `SECURITY` (every action except `CLICK`). `resource` accepts `ALL` (default) or one `Resource` value. `verdict` accepts `ALL` (default), `ALLOW`, or `DENY`. Unknown enum values, or a non-integer / negative `offset`, return 400. The response keeps `{ ok, total, allow, deny, logs }`, where the three counts are computed over the same filter as the rows.
- Produces: `fetchAuditLog(query?: AuditQuery)` in `src/components/rbac/api.ts`, where `AuditQuery = { q?: string; user?: string; action?: string; resource?: string; verdict?: string; limit?: number; offset?: number }`.

- [ ] **Step 1: Write the failing assertions in `scripts/check-rbac-api.mjs`**

```js
const clickFiltered = await request("/api/audit?action=CLICK&resource=STUDENTS&limit=500", { cookie: admin });
expect("click filter returns only clicks", clickFiltered.data?.logs?.every((log) => log.action === "CLICK" && log.resource === "STUDENTS"), true);
expect("click filter total matches rows", clickFiltered.data?.total, clickFiltered.data?.logs?.length);

const securityFiltered = await request("/api/audit?action=SECURITY&limit=500", { cookie: admin });
expect("security filter excludes clicks", securityFiltered.data?.logs?.some((log) => log.action === "CLICK"), false);

const deniedFiltered = await request("/api/audit?verdict=DENY&limit=500", { cookie: admin });
expect("verdict filter returns only denials", deniedFiltered.data?.logs?.every((log) => log.verdict === "DENY"), true);
expect("verdict filter counts add up", deniedFiltered.data?.allow + deniedFiltered.data?.deny, deniedFiltered.data?.total);

const userFiltered = await request("/api/audit?user=student&limit=500", { cookie: admin });
expect("user filter returns only that user", userFiltered.data?.logs?.every((log) => log.username === "student"), true);

const searched = await request("/api/audit?q=password&limit=500", { cookie: admin });
expect("search matches somewhere in the row", searched.data?.logs?.every((log) =>
  log.username.toLowerCase().includes("password") ||
  log.reason.toLowerCase().includes("password") ||
  log.resource.toLowerCase().includes("password")), true);

const firstPage = await request("/api/audit?limit=5&offset=0", { cookie: admin });
const secondPage = await request("/api/audit?limit=5&offset=5", { cookie: admin });
expect("paged pages differ", firstPage.data?.logs?.[0]?.id !== secondPage.data?.logs?.[0]?.id, true);
expect("paged page size", secondPage.data?.logs?.length <= 5, true);

expect("unknown action rejected", (await request("/api/audit?action=GHOST", { cookie: admin })).status, 400);
expect("unknown resource rejected", (await request("/api/audit?resource=BOGUS", { cookie: admin })).status, 400);
expect("unknown verdict rejected", (await request("/api/audit?verdict=MAYBE", { cookie: admin })).status, 400);
expect("negative offset rejected", (await request("/api/audit?offset=-1", { cookie: admin })).status, 400);
expect("non integer offset rejected", (await request("/api/audit?offset=abc", { cookie: admin })).status, 400);
```

- [ ] **Step 2: Run the check to verify it fails**

```powershell
npm run test:rbac-api
```

Expected: FAIL on `unknown action rejected` (currently 200) and on the filter assertions that the route ignores today.

- [ ] **Step 3: Implement the filters in `src/app/api/audit/route.ts`**

Build a `Prisma.AuditLogWhereInput` from the query parameters:

- `q` → `OR: [{ username: { contains: q } }, { reason: { contains: q } }, { resource: { contains: q } }]`
- `user` → `username: { contains: user }`
- `action === "SECURITY"` → `action: { not: "CLICK" }`; otherwise a specific action → `action`; `"ALL"` → no constraint
- `resource` → `resource` when not `"ALL"`
- `verdict` → `verdict` when not `"ALL"`

Validate before querying: `action` must be `ALL`, `SECURITY`, or a member of the `Action` enum; `resource` must be `ALL` or a member of the `Resource` enum; `verdict` must be `ALL`, `ALLOW`, or `DENY`; `offset` must be an integer `>= 0`. Each failure returns `NextResponse.json({ ok: false, error: "..." }, { status: 400 })`. Keep the existing `limit` validation.

Apply the same `where` to all three queries:

```ts
const [total, byVerdict, logs] = await Promise.all([
  db.auditLog.count({ where }),
  db.auditLog.groupBy({ by: ["verdict"], _count: { _all: true }, where }),
  db.auditLog.findMany({
    where,
    orderBy: { timestamp: "desc" },
    skip: offset,
    take: limit,
    include: { user: { select: { name: true } } },
  }),
]);
```

The response shape stays `{ ok, total, allow, deny, logs }`.

- [ ] **Step 4: Extend `fetchAuditLog` in `src/components/rbac/api.ts`**

Replace the numeric `limit` parameter with an options object:

```ts
export interface AuditQuery {
  q?: string;
  user?: string;
  action?: string;
  resource?: string;
  verdict?: string;
  limit?: number;
  offset?: number;
}

export async function fetchAuditLog(query: AuditQuery = {}): Promise<{ ok: boolean; logs?: AuditEntry[]; total?: number; allow?: number; deny?: number; error?: string }> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === "" || value === "ALL") continue;
    params.set(key, String(value));
  }
  const res = await fetch(`/api/audit?${params.toString()}`, { cache: "no-store" });
  return json(res);
}
```

`limit` defaults to the server's default of 100 when omitted. Update the existing call site in `src/components/rbac/AuditLog.tsx` in this task so the tree typechecks on its own:

```tsx
const res = await fetchAuditLog({ limit: 200 });
```

Task 6 replaces that call with the full filter set.

- [ ] **Step 5: Run the check to verify it passes**

```powershell
npm run test:rbac-api
```

Expected: every line reports `PASS`.

- [ ] **Step 6: Typecheck**

```powershell
npx tsc --noEmit
```

Expected: no errors — the existing `AuditLog.tsx` call site was updated to `fetchAuditLog({ limit: 200 })` in Step 4.

---

### Task 6: The audit log filter bar, paging, and live feed

**Files:**
- Modify: `src/components/rbac/AuditLog.tsx`

**Interfaces:**
- Consumes: `fetchAuditLog(query: AuditQuery)` from Task 5.
- Produces: the Audit Log tab with a search box, a username box, an event-type dropdown, a resource dropdown, server-side verdict tabs, a "Load older" button, and a CLICK badge.

- [ ] **Step 1: Add the filter state and the query builder**

State in `AuditLog`:

```tsx
const [query, setQuery] = useState("");
const [user, setUser] = useState("");
const [action, setAction] = useState("ALL");
const [resource, setResource] = useState("ALL");
const [verdict, setVerdict] = useState<"ALL" | "ALLOW" | "DENY">("ALL");
const [olderLoaded, setOlderLoaded] = useState(false);
```

Build the request arguments in one place:

```tsx
function params(offset = 0) {
  return {
    q: query.trim(),
    user: user.trim(),
    action,
    resource,
    verdict,
    limit: 200,
    offset,
  };
}
```

- [ ] **Step 2: Reload when a filter changes**

A `useEffect` on `[query, user, action, resource, verdict]` re-runs `load()` with `params(0)`, resets `olderLoaded` to false, and clears the "new events" badge. The search box is debounced by 300 ms so typing does not fire a request per keystroke — each request writes a `VIEW`/`AUDIT` row, and the debounce keeps that to one row per search.

- [ ] **Step 3: Replace the client-side verdict filter with the server-side one**

Delete the `filter` state and the `filtered` array. The `ALL / ALLOW / DENY` buttons now set the `verdict` state, and the table renders `logs` directly.

- [ ] **Step 4: Add "Load older"**

A button below the table calls `fetchAuditLog(params(logs.length))` and appends the returned rows to `logs`, then sets `olderLoaded` to true. Hide the button when `total <= logs.length`.

- [ ] **Step 5: Stop the live poll from clobbering loaded history**

Keep polling `/api/audit/head` every 3 seconds. When the head id changes: if `olderLoaded` is false, reload the list; otherwise only set the "new events" badge and leave the loaded rows alone. "Jump to newest" clears the badge, resets `olderLoaded`, and reloads with `params(0)`.

- [ ] **Step 6: Add the filter bar and the CLICK badge**

Above the table, add:

- a search `Input` bound to `query` (placeholder `Search user, action, or reason`),
- a username `Input` bound to `user` (placeholder `User`),
- an event-type `Select` (from `@/components/ui/select`) with options `All events`, `Security events only` (`action="SECURITY"`), `Login`, `Logout`, `View`, `Add`, `Edit`, `Delete`, `Click`,
- a resource `Select` with `All resources` plus each of `STUDENTS`, `COURSES`, `PERMISSIONS`, `AUDIT`, `ACCOUNTS`, `PASSWORD_REQUESTS`, `SETTINGS`,
- the existing verdict buttons, now setting `verdict`.

In the Action column, render a badge for `CLICK` rows (sky border and text) beside the existing `POLICY` badge handling, so the click trail is visually distinct.

- [ ] **Step 7: Typecheck, lint, and verify**

```powershell
npx tsc --noEmit
npm run lint
```

Then with the dev server running: open the Audit Log tab as admin, switch the event-type dropdown to `Click`, and confirm only click rows remain and the three stat cards show the click counts. Change the username box to `student` and confirm the table narrows. Click "Load older" and confirm older rows append and are not replaced when a new event arrives.

---

### Task 7: One audit row per policy-graph page open

**Files:**
- Modify: `src/app/graph/route.ts`
- Modify: `scripts/check-rbac-api.mjs`

**Interfaces:**
- Consumes: `writeAudit` from `src/lib/audit.ts`; `getCurrentUser` from `src/lib/session.ts`.
- Produces: `GET /graph` writes one `VIEW` / `PERMISSIONS` row with reason `POLICY GRAPH VIEWED`. `GET /api/graph` writes nothing — the graph page polls it every 5 seconds.

- [ ] **Step 1: Write the failing assertions in `scripts/check-rbac-api.mjs`**

```js
const graphRowsBefore = (await request("/api/audit?resource=PERMISSIONS&limit=500", { cookie: admin })).data?.total ?? 0;
await requestText("/graph", admin);
const graphRowsAfter = (await request("/api/audit?resource=PERMISSIONS&limit=500", { cookie: admin })).data?.total ?? 0;
expect("graph page open records one row", graphRowsAfter - graphRowsBefore, 1);

const graphLog = findLog(logs, (log) => log.resource === "PERMISSIONS" && log.reason === "POLICY GRAPH VIEWED");
expect("graph view action", graphLog?.action, "VIEW");
expect("graph view verdict", graphLog?.verdict, "ALLOW");
expect("graph view user", graphLog?.username, "admin");

const polledBefore = (await request("/api/audit?resource=PERMISSIONS&limit=500", { cookie: admin })).data?.total ?? 0;
for (let i = 0; i < 3; i += 1) await request("/api/graph");
const polledAfter = (await request("/api/audit?resource=PERMISSIONS&limit=500", { cookie: admin })).data?.total ?? 0;
expect("graph data polls record nothing", polledAfter, polledBefore);
```

`requestText` already exists in that script. The `logs` list must be re-read after the graph request so the new row is in it.

- [ ] **Step 2: Run the check to verify it fails**

```powershell
npm run test:rbac-api
```

Expected: FAIL on `graph page open records one row` (0 rows added).

- [ ] **Step 3: Implement the write in `src/app/graph/route.ts`**

Import `getCurrentUser` and `writeAudit`, plus `Action` and `Resource` from `@prisma/client`. In the `GET` handler, after the localhost check, write one row:

```ts
const user = await getCurrentUser();
await writeAudit({
  userId: user?.id ?? null,
  username: user?.username ?? "(anonymous)",
  role: user?.role ?? null,
  action: Action.VIEW,
  resource: Resource.PERMISSIONS,
  verdict: "ALLOW",
  reason: "POLICY GRAPH VIEWED",
});
```

- [ ] **Step 4: Run the check to verify it passes**

```powershell
npm run test:rbac-api
```

Expected: every line reports `PASS`.

---

### Task 8: Full verification

**Files:** none — verification only.

- [ ] **Step 1: Static checks**

```powershell
npx tsc --noEmit
npm run lint
```

Expected: no errors.

- [ ] **Step 2: The whole check suite**

With `npm run dev` running on port 3000:

```powershell
npm run test:permissions
npm run test:click-audit
npm run test:client
npm run test:account-security
npm run test:rbac-api
npm run test:graph
npm run test:dev
```

Expected: every script prints its success line and exits 0.

- [ ] **Step 3: Production build**

```powershell
npm run build
```

Expected: the build succeeds with no type errors.

- [ ] **Step 4: Update the documentation**

- `scripts/readme.md`: add `npm run test:click-audit` to the Verification block, and note that the audit log records UI interactions.
- `src/components/rbac/AuditLog.tsx`: the descriptive paragraph under the heading says "Every authentication attempt and every access decision — allowed or denied — is recorded here." Extend it to mention that meaningful UI interactions are recorded too.

- [ ] **Step 5: Report the residual risk**

State plainly: the `prisma/dev.db.bak` copy still exists and can be deleted; the click trail records every meaningful click, so a busy demo session writes a row per click; and the graph row is written per page open, so the embedded graph in the Admin Portal records one row per portal visit.
