# Single-Port Admin Portal and Account Recovery Design

**Date:** 2026-11-26
**Status:** Approved by direct implementation request after interactive layout review

## Intent

Deliver the complete RBAC simulator as one professional Next.js application at `http://localhost:3000`. Administrators need one operational portal for account ownership, password recovery, policy oversight, and audit accountability. Faculty and students need focused, least-privilege views. The animated policy graph remains part of the product but moves to `http://localhost:3000/graph`; port 5000 is removed.

## Goals

- Admin-only management of Admin, Faculty, and Student accounts.
- Explicit account activation state; deactivate instead of deleting history.
- Faculty and Student reset requests addressed only to administrators.
- Admin-entered, one-time temporary passwords visible to the target user in Settings.
- Forced password replacement before the target user can access other application resources.
- Settings and direct password changes for every role.
- Admin Portal overview linking all administrative duties.
- One Next.js process and one public port: 3000.
- Server-enforced default-deny permissions, including new account and recovery duties.
- Policy graph generated from the same canonical permission matrix as APIs and UI.

## Non-goals

- Email, SMS, or external identity-provider delivery.
- A separate Owner role.
- Student-to-student, Faculty-to-other-user, or arbitrary-user reset delivery.
- Hard deletion of users or audit history.
- A second graph service, port, or duplicated policy source.
- New runtime dependencies.

## Confirmed accounts

| Username | Initial password | Role | Duties |
|---|---|---|---|
| `admin` | `admin123` | Admin | Full student/course access, policy, audit, account, reset-request, and settings access |
| `admin2` | `admin321` | Admin | Same full powers as `admin` |
| `faculty` | `faculty123` | Faculty | View/Add/Edit Students and Courses; own reset request and password |
| `student` | `student123` | Student | View Students and Courses; own password and reset-request access |

New usernames are trimmed and lowercased, must be 3-32 characters matching `[a-z0-9._-]`, and start with a letter. They are unique. Display names are 2-80 characters. Passwords are 8-128 characters; a replacement must differ from the current credential. No historical-password store is added. Administrators choose initial passwords when creating accounts and choose recovery temporary passwords when issuing a reset. Newly created accounts must replace their initial password on first use; the four confirmed seeded accounts are exempt.

## Roles and access

### Admin

- View/Add/Edit/Delete Students and Courses.
- View Permissions and Audit Log.
- View, create, reset, deactivate, and reactivate Admin, Faculty, and Student accounts.
- View, issue temporary passwords for, and reject Faculty/Student reset requests.
- Change own password.

### Faculty

- View/Add/Edit Students and Courses.
- No Delete.
- No account-management, reset-resolution, policy, or audit access.
- Submit and view own reset-request history.
- View an issued temporary password for own account in Settings.
- Change own password.

### Student

- View Students and Courses.
- Submit and view own reset-request history.
- View an issued temporary password for own account in Settings.
- Change own password.
- Cannot address a reset request to Faculty, another Student, or an arbitrary username.

Stored role names use `ADMIN`, `FACULTY`, and `STUDENT`. The old visible `Teacher` label is removed.

## Workflows

### Create account

1. Admin opens Admin Accounts and chooses Create account.
2. Admin supplies username, display name, role, and initial password.
3. Server validates input, normalizes username, prevents duplicate names, hashes the password, creates an active account with `mustChangePassword` enabled, and writes an audit event.
4. Account appears in Admin Portal counts and Admin Accounts list.

### Deactivate account

1. Admin chooses Deactivate on an account.
2. Server rejects self-deactivation and deactivation of the final active administrator.
3. Server marks the account inactive; login is rejected.
4. Existing records and audit history remain.
5. Admin may reactivate a previously deactivated account.

### Faculty/Student reset request

1. Faculty or Student opens Settings and chooses Request password reset.
2. Server creates one active request for that requester and writes an audit event. The request has no recipient field; only administrators can list and resolve it.
3. Admin sees the request in Admin Portal and Password Requests.
4. Admin either rejects it or enters and issues a temporary password.
5. The target user sees the temporary password and request state only in their own Settings.
6. The temporary password becomes a second valid credential until the target replaces the password; the prior credential remains valid during that window so the target cannot be locked out.
7. The target must replace the password before accessing Students, Courses, or other protected resources.

### Direct administrative reset

An Admin may reset any account from Admin Accounts without a Faculty/Student request. The server creates an audit-backed recovery record, validates and stores the Admin-entered temporary credential for target-user delivery, and forces a password change. The temporary credential remains usable until the target replaces the password; the prior credential remains valid during that window. A direct reset is blocked while the target already has an active request. Self-reset is not allowed through account administration because Admins can use Settings.

### Password change

1. Authenticated user opens Settings and supplies current, new, and confirmation passwords.
2. Server verifies the current credential, rejects an unchanged/weak/mismatched replacement, hashes the new credential, clears both the temporary credential and any active recovery request, and writes an audit event.
3. Other sessions are not invalidated unless the existing session system supports it; no session-wide logout feature is added in this scope.

## Data model

- `User`: retain the existing display-name field, add `status`, `mustChangePassword`, current-password hash, and temporary-password hash/ciphertext/expiry fields; replace the public Teacher role with Faculty.
- `PasswordRequest`: requester, status (`PENDING`, `TEMP_PASSWORD_ISSUED`, `COMPLETED`, `REJECTED`, `EXPIRED`), source (`STUDENT`, `FACULTY`, or `ADMIN`), temporary-password delivery data, requested/resolved timestamps, and resolving administrator.
- Audit records: account creation, activation/deactivation, temporary-password issuance, request rejection, request completion, and password changes.
- Deletion remains unavailable; status changes preserve accountability.

The temporary password must be recoverable by the target user after administrator action but never exposed through account lists, audit payloads, graph payloads, or another user's Settings response. Use authenticated encryption with an application secret; never store plaintext. A temporary credential is valid for 24 hours and remains usable only until the target replaces the password. The current credential remains valid during that window, avoiding lockout if the temporary credential expires unused. Expired requests are resolved lazily and can be reissued by an Admin.

Password credentials use Node's built-in `scrypt` with per-user salts. Existing SHA-256 demo credentials may be verified once for compatibility and upgraded on successful login; new and changed passwords always use the new format. No dependency is added.

Existing local data is preserved: stored `TEACHER` roles and historical audit roles are mapped to `FACULTY`; the confirmed `faculty` account is upserted; a legacy `teacher` account is deactivated rather than deleted.

## Authorization model

`src/lib/rbac.ts` remains the canonical matrix. It gains account, password-request, and settings resources/actions so the UI, APIs, and graph cannot drift. Missing combinations remain denied.

Protected account and request routes use authenticated server-side checks in addition to UI visibility. A user with `mustChangePassword` is limited to self-service password completion and viewing their own recovery state; other protected APIs return a distinct password-change-required response.

Trust-boundary rules include username/password validation, last-active-admin protection, self-deactivation protection, self-reset protection, one-active-request protection per user, and no client-supplied request recipient. `PENDING` and `TEMP_PASSWORD_ISSUED` are active states. A pending request becomes `TEMP_PASSWORD_ISSUED` when an Admin issues a credential, `COMPLETED` when the target changes the password, `REJECTED` when an Admin rejects it, and `EXPIRED` when its 24-hour temporary credential lapses. Rejection is unavailable after issuance. A target password change resolves any active request.

## API surface

- `GET /api/accounts` — Admin: list accounts.
- `POST /api/accounts` — Admin: create account.
- `PATCH /api/accounts/[id]` — Admin: activate/deactivate account.
- `POST /api/accounts/[id]/reset-password` — Admin: issue an Admin-entered temporary password and recovery record.
- `GET /api/password-requests` — Admin: pending plus history; Student: own requests only.
- `POST /api/password-requests` — Faculty/Student: create own request.
- `POST /api/password-requests/[id]/generate-password` — Admin: issue an Admin-entered temporary password.
- `POST /api/password-requests/[id]/reject` — Admin: reject request.
- `GET /api/settings` — current user: profile, own recovery state, temporary password when issued.
- `POST /api/settings/password` — current user: change password.

Responses exclude password hashes, encryption material, and other users' temporary credentials.

## UI

### Navigation

Admin: Admin Portal, Students, Courses, Permissions, Audit Log, Admin Accounts, Password Requests, Settings, and link to `/graph`.
Faculty: Students, Courses, Settings.
Student: Students, Courses, Settings.

### Admin Portal

Professional dark security-console overview containing:

- Active Admin/Faculty/Student counts.
- Pending recovery count.
- Direct links to Accounts and Password Requests.
- Owner checklist for identity ownership, credential recovery, policy oversight, and accountability.
- Link to the `/graph` policy visualization.

### Admin Accounts

Account list with username, display name, role, status, and created date; create form; activate/deactivate action; reset-password action; no delete action.

### Password Requests

Pending Faculty/Student requests, issue/reject actions, request status, and retained recent history. The Admin enters the temporary password; the Admin view never reveals it after issuance.

### Settings

All roles can change their own password. Every role sees its own recovery state and issued temporary password in Settings; Faculty and Students can create a self-targeted reset request. A forced-change account sees only Settings until the password is changed.

### Accessibility

The graph includes a keyboard-readable semantic policy table or equivalent, not only Canvas output. Status changes use concise live-region updates without repeating identical announcements. All controls have labels and visible focus states.

## Single-port graph

- `GET /graph` returns the graph page only for localhost requests from `localhost`, `127.0.0.1`, or `::1`; role authentication is not required.
- A same-origin policy/audit endpoint applies the same localhost guard and serves the canonical matrix and safe audit fields only.
- The graph UI keeps filters, orbit/zoom, animation, reduced-motion fallback, and readable labels.
- The old Node graph server, port-5000 launcher, and duplicated scripts are removed.
- `npm run dev` starts only Next.js on port 3000.
- `npm run build`, lint, TypeScript, and all regression suites verify the single-app result.

## Audit and privacy

Audit entries record actor, role, action, resource, result, reason, and safe metadata. Password values, hashes, temporary delivery data, and unrelated record contents never appear in audit API, graph API, logs, or client account lists.

## Verification

- Database schema and seed expose Admin, Admin2, Faculty, and Student accounts.
- Anonymous, Admin, Admin2, Faculty, and Student authorization matrices are asserted.
- Duplicate usernames, invalid input, self-deactivation, final-admin deactivation, duplicate active requests, and forced-change bypasses fail safely.
- Temporary passwords are visible only to their target user in Settings and disappear after change.
- `/graph` and its data endpoint reject non-localhost requests and expose no secrets.
- Graph keyboard policy output and exact matrix counts are asserted.
- Main page, login/logout, forced reset, account management, request handling, Settings, and `/graph` pass browser-flow checks on port 3000.

## Builder calls

- Use one Next.js process and remove port 5000 rather than retaining an alias.
- Keep the Admin Portal as an overview with focused tabs; do not merge all administration into one giant page.
- Admin supplies initial passwords for newly created accounts and recovery temporary passwords when issuing resets.
- Use built-in Node cryptography; do not add bcrypt/argon dependencies.
- Preserve the existing visual language while tightening hierarchy, spacing, focus states, and responsive behavior.
