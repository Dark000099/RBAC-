# Role-Based Access Control (RBAC) Simulator

**PBL Activity 4 — Cryptography & Network Security**

## Overview

The runnable source is a single Next.js application on port 3000. It demonstrates authentication, server-enforced default-deny authorization, managed accounts, Faculty/Student password recovery, account audit history, a UI-click audit trail, and a 3D permissions lattice.

## Run

```bash
npm install
npm run db:push
npm run seed
npm run dev
```

Open `http://localhost:3000`. The graph is available at `http://localhost:3000/graph` and is embedded in Admin Portal. Port 5000 is not used.

## Seeded Accounts

| Username | Password | Role |
|---|---|---|
| `admin` | `admin123` | Admin |
| `admin2` | `admin321` | Admin |
| `faculty` | `faculty123` | Faculty |
| `student` | `student123` | Student |

New accounts use an Admin-chosen initial password and must replace it at first sign-in.

## Main Workflows

- Admin Portal: live role counts, pending recovery work, owner duties, and embedded policy graph.
- Admin Accounts: create, activate, deactivate, reactivate, and direct reset without deleting history.
- Password Requests: Faculty and Student submit self-targeted requests; Admin enters the temporary password or rejects the request.
- Settings: every role views its own recovery state, receives its issued temporary password, and changes its own password.
- Forced change: a temporary-password user can access only Settings until replacement.

## Policy

The canonical matrix has 84 cells, 32 explicitly allowed and 52 default-denied.

- Admin: full Students/Courses, matrix/audit view, account management, recovery resolution, and Settings.
- Faculty: view/add/edit Students/Courses, own reset request, and Settings.
- Student: view Students/Courses, own reset request, and Settings.

The same `src/lib/rbac.ts` matrix drives UI visibility, API enforcement, audit decisions, and the graph.

## Security

- Node `scrypt` with per-user salts for current passwords.
- Legacy SHA-256 demo hashes upgrade once after successful login.
- AES-256-GCM for target-only temporary-password delivery.
- Temporary credentials expire after 24 hours and remain valid only until replacement.
- Inactive accounts cannot log in or use existing sessions.
- Account lists, audit responses, and graph payloads exclude credential material and record contents.

## Verification

```bash
npm run lint
npx tsc --noEmit
npm run test:permissions
npm run test:account-security
npm run test:rbac-api
npm run test:client
npm run test:graph
npm run test:dev
python scripts/check-account-flows.py
```

The live API and browser checks require the Next.js dev server on port 3000.

## Important Source Files

- `src/lib/rbac.ts` — canonical policy
- `src/lib/auth.ts` — shared server authorization gate
- `src/lib/account-service.ts` — recovery transitions
- `src/app/api/accounts/` — Admin account APIs
- `src/app/api/password-requests/` — request APIs
- `src/app/api/settings/` — own Settings and password change
- `src/app/api/graph/route.ts` — safe graph payload
- `src/app/graph/route.ts` — localhost-only graph
- `src/lib/audit.ts` — audit row writer
- `src/lib/click-audit.ts` — rules for which UI clicks are recorded
- `src/app/api/audit/ui/route.ts` — records a UI click as an audit row
- `src/components/rbac/` — role-aware portal UI
- `prisma/schema.prisma` — users, requests, records, and audit log
