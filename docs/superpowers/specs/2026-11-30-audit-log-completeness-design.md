# Audit Log Completeness — Design

Date: 2026-11-30
Status: awaiting approval

## Intent

The audit log must answer two questions from one place an admin can read live:

1. **Who did what to the system** — logins, logouts, permission changes, account
   creation and lifecycle, record edits, password recovery, every allow/deny verdict.
2. **Who clicked what** — meaningful UI interactions: tab switches, opening an
   Add/Edit form, toggling a permission cell, Refresh, filter changes, portal
   navigation, opening the 3D policy graph.

Today the log answers question 1 well and question 2 not at all: any interaction
that never reaches the server (opening a dialog, switching tabs, clicking a
matrix cell before the save lands) is invisible. The log also cannot be
filtered by user, action, or resource, and only ever shows the newest 200 rows.

## Goals

- Every meaningful UI interaction is recorded with the acting user, the section
  it happened in, and a readable label.
- The existing security trail stays exactly as it is — no regressions.
- One table, one list: the admin filters the log down to the trail they want
  (security events, one user, one action, one resource, a text search).
- History is reachable: page back past the newest window instead of being
  capped at 200 rows forever.

## Non-goals

- No keystroke logging, no form-field values, no Cancel/close clicks, no clicks
  on disabled controls (a disabled button fires no click event).
- No CSV export, no IP or user-agent capture, no alerting, no retention or
  rotation policy.
- No separate table or tab for click events — same log, filtered.
- No manual per-button wiring in every component; one delegated listener
  captures the whole app.
- No change to the RBAC matrix: `ALL_ACTIONS` stays `VIEW, ADD, EDIT, DELETE`,
  so the 84-cell policy and the graph payload are untouched.

## How it works

### 1. Storage

Add `CLICK` to the `Action` enum in `prisma/schema.prisma`. Click rows reuse
the existing columns — no new table, no new column:

| column | value for a click |
|---|---|
| `action` | `CLICK` |
| `resource` | section the click happened in (existing `Resource` enum) |
| `verdict` | `ALLOW` (the click was performed; RBAC verdicts for the resulting request are logged separately) |
| `reason` | `UI — clicked "Add student"` |

`ACTION_LABELS` in `src/lib/rbac.ts` gains `CLICK: "Click"` so the
`Record<Action, string>` type stays complete. `ALL_ACTIONS` is an explicit list
and is **not** changed, so `check-permissions.mjs` (84 cells) and
`check-rbac-graph.ts` keep passing.

Schema is applied with `npm run db:push`. SQLite may rebuild the `AuditLog`
table when the enum changes: row count is checked before and after, and
`npm run seed` restores the demo data if anything is lost.

### 2. Click capture (client)

New file `src/components/rbac/click-audit.ts` exporting a
`useClickAudit(resourceFor: () => Resource)` hook. Mounted once in
`Dashboard.tsx`; it attaches a single delegated `click` listener on `document`
in the capture phase.

Rules:

- Ignore clicks whose target is inside `input`, `textarea`, `select`, or a
  `contenteditable` element — those are typing, not clicking.
- Ignore clicks on a Cancel / Close / dismiss control: the dialog close button
  and any control whose visible label is `cancel`, `close`, or `×`.
- Ignore clicks with no interactive target (`button`, `a[href]`,
  `[role=tab]`, `[role=checkbox]`, `[role=switch]`, `[role=option]`) — plain
  text is not a click.
- Ignore `role=combobox` triggers: opening a dropdown menu is not a choice.
  Record the chosen `role=option` instead (the Radix select renders options in
  a portal), so the trail says "Student Records", not "Select resource".
- Label resolution, first match wins: `aria-label` → `title` → visible text
  (including `sr-only` text, so icon-only buttons such as the per-row
  Edit/Delete actions resolve to "Edit" / "Delete"). Whitespace collapsed,
  truncated to 80 characters.
- The header "3D Policy Graph" link renders two responsive spans, so its
  `textContent` would read "3D Policy GraphGraph". It gets an explicit
  `aria-label` (one line in `Dashboard.tsx`), which also improves its
  accessibility.
- Resource resolution: the active Dashboard tab maps to a `Resource`
  (`students → STUDENTS`, `courses → COURSES`, `matrix → PERMISSIONS`,
  `audit → AUDIT`, `accounts → ACCOUNTS`, `portal → ACCOUNTS`,
  `password-requests → PASSWORD_REQUESTS`, `settings → SETTINGS`). A click on
  "3D Policy Graph" resolves to `PERMISSIONS` regardless of tab.
- "Sign out" is not recorded as a click: the `LOGOUT` row already records that
  event, and the session cookie is cleared before a fire-and-forget POST could
  land.
- The request is fire-and-forget (`keepalive`); a failure is swallowed so a
  click never breaks the UI.

### 3. Click capture (server)

New route `POST /api/audit/ui`.

- Body: `{ label: string, resource: string }`.
- Authentication: the caller's session must exist. It is **not** gated on the
  `AUDIT` permission — students and faculty click buttons too, and their
  clicks are recorded even though only admins may read the log. Gating it on
  `AUDIT` would write a `DENY` row per click for every non-admin.
- An unauthenticated POST is rejected with 401 and writes one `DENY` row
  (`CLICK` / `AUDIT`, username `(anonymous)`, reason `DENIED: not
  authenticated`) — the house pattern for every protected endpoint, so a
  forged click attempt is visible in the trail.
- Validation: `resource` must be a valid `Resource`; `label` is trimmed, has
  control characters stripped, and is capped at 80 characters. Invalid input is
  rejected with 400; it is never written.
- Write: `action = CLICK`, `resource` as given, `verdict = ALLOW`,
  `reason = 'UI — clicked "<label>"'`, user and role taken from the session —
  never from the request body.
- `resourceId` stays null on click rows. The label identifies the control;
  extracting the affected record's id out of the DOM would be fragile for no
  gain, and the server-side edit rows already carry it.

### 4. Missing server event: the policy graph

`GET /api/graph` currently writes nothing, so opening the 3D policy graph
directly by URL is invisible.

The write goes on the **HTML route** (`GET /graph`), not the data endpoint:
the graph page polls `/api/graph` every 5 seconds, so a row per data fetch
would add ~12 rows a minute for every open graph and drown the trail.

- One row per graph page open: `action = VIEW`, `resource = PERMISSIONS`,
  `reason = "POLICY GRAPH VIEWED"`.
- The actor is the session user. With no session the row is still written as
  username `(anonymous)`, role `null`, verdict `ALLOW` — the graph is allowed
  on localhost, so this is a view, not a denial.
- The Admin Portal's embedded iframe loads `/graph?embed=1`, so an admin
  portal visit records one row.

### 5. Audit log UI

Every filter is server-side, so the stat cards always describe the rows on
screen. `GET /api/audit` gains optional query parameters, all validated and
ignored when absent:

- `q` — case-insensitive substring match on username, reason, or resource.
- `user` — substring match on username.
- `action` — `ALL` (default), a single action (`LOGIN`, `LOGOUT`, `VIEW`,
  `ADD`, `EDIT`, `DELETE`, `CLICK`), or `SECURITY`, meaning every action
  except `CLICK`.
- `resource` — a single resource.
- `verdict` — `ALL` (default), `ALLOW`, or `DENY`.
- `offset` — rows to skip, for paging back through history.

An unknown `action`, `resource`, or `verdict`, or a non-integer / negative
`offset`, is rejected with 400 — the same contract the existing `limit`
parameter already has.

The response keeps `total`, `allow`, `deny`, and `logs`. Counts are computed
over the same filter as the rows, so `allow + deny = total` holds for any
filter combination, and with no filters they stay global and
`check-rbac-api.mjs` ("audit stats report global counts") still passes.

`AuditLog.tsx` gains a filter bar above the table:

- text search box (maps to `q`),
- username box (maps to `user`),
- event-type dropdown: All events / Security events only / Login / Logout /
  View / Add / Edit / Delete / Click (maps to `action`),
- resource dropdown (maps to `resource`),
- the existing `ALL / ALLOW / DENY` verdict tabs, now server-side
  (maps to `verdict`),
- a "Load older" button that pages back with `offset` and appends.

`CLICK` rows get their own badge colour so the click trail is visually
distinct from security events.

**Live feed vs. loaded history.** The 3-second poll replaces the list only
while the view is at the newest window. Once "Load older" has appended
history, a new event bumps the existing "N new events — jump to newest"
badge instead of replacing the list, so paging back through history is not
undone by the feed.

## Coverage after this change

| Event | Recorded today | After |
|---|---|---|
| Login success / failure / deactivated | yes | yes |
| Logout | yes | yes |
| Every allow/deny verdict on every API call | yes | yes |
| Permission cell edit (before → after) | yes | yes |
| Account created / deactivated / reactivated / password reset | yes | yes |
| Student + course create/edit/delete (with field-level changes) | yes | yes |
| Password request raised, temp password issued, rejected, completed | yes | yes |
| Own password change | yes | yes |
| Failed validation of any write | yes | yes |
| Tab switch | no | **yes (CLICK)** |
| Open Add/Edit form | no | **yes (CLICK)** |
| Permission cell toggle | yes (the resulting edit) | yes + **the click** |
| Refresh / filter / Load older | no | **yes (CLICK)** |
| Admin Portal nav buttons | no | **yes (CLICK)** |
| Open 3D policy graph | no | **yes (CLICK + VIEW/PERMISSIONS)** |
| Direct URL access to the graph data | no | **yes (VIEW/PERMISSIONS)** |

## Risks

- `db push` rebuild risk on SQLite for the enum change — mitigated by the
  before/after row count and reseed.
- Click volume: one row per meaningful click. The live feed polls the newest
  event id every 3s and reloads only when it changes; the poll endpoint already
  excludes `VIEW`/`AUDIT` rows so the log does not pollute itself.
- A click inside the audit tab writes a row, which triggers one reload of that
  tab — intended, and it settles after the click.
- The click endpoint must never require the `AUDIT` permission, or every
  non-admin click would be logged as a denial.

## Verification

- `npm run db:push`, then `npm run test:permissions`, `npm run test:graph`,
  `npm run test:rbac-api` (existing assertions still pass).
- New assertions in `scripts/check-rbac-api.mjs`: a click posted as a student
  is stored with the student's username, role, `CLICK` action, and the given
  resource; an unauthenticated click is rejected with 401 and writes one
  `CLICK`/`AUDIT` denial row (the "anonymous denial coverage" map gains
  `"CLICK:AUDIT": 1`); an invalid resource is rejected with 400; the filtered
  audit query returns only matching rows.
- `npm run build` and `npm run lint` pass.

## Reviewer resolutions

A reviewer read this design before implementation and raised nine points. All
nine are settled here:

| # | Point | Resolution |
|---|---|---|
| 1 | Graph page polls `/api/graph` every 5s — a row per fetch would flood the log | Audit the HTML route (`/graph`), one row per page open; the polled data endpoint writes nothing |
| 2 | Actor when the graph page has no session | Row is still written: username `(anonymous)`, role `null`, verdict `ALLOW` (localhost access is allowed, not denied) |
| 3 | Unauthenticated `POST /api/audit/ui` | 401 plus one `DENY` row, matching the house pattern for every protected endpoint |
| 4 | Which filters the UI must offer | Search box, username box, event-type dropdown (incl. "Security events only"), resource dropdown, verdict tabs |
| 5 | Do the counts include the verdict filter | Verdict moves server-side, so the cards always match the rows and `allow + deny = total` holds for any filter |
| 6 | Live poll clobbering loaded history | The poll only replaces the list at the newest window; with older pages loaded it bumps the "new events" badge instead |
| 7 | Which click represents a dropdown choice | Record `role=option` (the chosen value); skip the `role=combobox` trigger |
| 8 | `resourceId` on click rows | Stays null — the label identifies the control, and server-side edit rows already carry the id |
| 9 | Invalid filter values | 400, the same contract the existing `limit` parameter has |
