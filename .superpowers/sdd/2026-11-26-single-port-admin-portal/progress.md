# SDD ledger — plan: docs/superpowers/plans/2026-11-26-single-port-admin-portal.md

Workspace note: checkout is not a Git repository, so `.superpowers/sdd` scripts that require Git cannot run. This file is the durable ledger; no commit ranges are available.

Pre-flight: Task 1 -> Task 2 shares `Role.FACULTY`, account status, `mustChangePassword`, password-request state, and credential interfaces; Task 2 -> Task 3 shares canonical permission checks and forced-change enforcement; Task 2 -> Task 4 shares role permission projection; Task 2 -> Task 5 shares the canonical matrix and safe audit fields; Task 3 -> Task 4 shares account/request/settings response contracts.

Builder ruling: temporary password is a second valid credential until the target replaces its password; it does not invalidate the current credential prematurely. This prevents lockout while allowing a logged-out target to authenticate. Cost if wrong: temporary and current credentials overlap until replacement.
Builder ruling: every role sees only its own recovery state and issued temporary password in Settings; Faculty and Students can submit self-targeted requests, while only Administrators resolve them. Cost if wrong: Faculty receives one additional recovery capability.
Builder ruling: request states are PENDING -> TEMP_PASSWORD_ISSUED -> COMPLETED, PENDING -> REJECTED, and any unresolved request -> EXPIRED; active means PENDING or TEMP_PASSWORD_ISSUED. Admin-source resets create an issued request directly and count as active. A direct reset is blocked while a request is active. Cost if wrong: request history/action labels differ.
Builder ruling: newly created accounts require first-login password replacement; confirmed seeded accounts do not. Cost if wrong: newly created users encounter one extra forced step.
Builder ruling: usernames are trimmed/lowercased, 3-32 characters, `[a-z0-9._-]`, and start with a letter; passwords are 8-128 characters, replacement must differ from the current credential, and no historical-password store is added. Cost if wrong: one account-creation/password edge is stricter or looser than expected.
Builder ruling: `/graph` remains available to any localhost caller, including `localhost`, `127.0.0.1`, and `::1`; guard both Host and forwarded remote address and reject remote requests. Cost if wrong: graph access is broader than role-based Admin-only.
Builder ruling: preserve local database contents. Convert stored TEACHER roles and historical audit roles to FACULTY; upsert confirmed `faculty`; deactivate any legacy `teacher` account rather than deleting it. Cost if wrong: legacy teacher access is retired rather than retained.

Task 3: Ruling: an expired temporary credential does not clear `mustChangePassword` — the prior credential remains valid for Settings replacement, while an Admin can directly reissue recovery — cost if wrong: the target remains in forced Settings until replacement/reissue.
Task 4/5: Ruling: later direct requirements supersede the original Student-only/server-generated recovery design — Faculty can request own recovery, Admin enters and confirms temporary passwords, and the canonical matrix now has 32 allowed cells. Cost if wrong: recovery exposes one extra self-service role and server no longer generates temporary credentials.
Task 6: Ruling: retain and rewrite `scripts/check-rbac-dev.mjs` because the Task 6 interface requires `npm run test:dev` even though the file list says to delete it. Cost if wrong: one stale smoke-test filename remains instead of a missing test command.

Task 1: complete (tests: `npm run test:account-security` → passed; no commit range: checkout is not a Git repository)
Task 2: complete (tests: `npm run test:permissions` → 84-cell policy passed; `npm run test:rbac-api` → FAILURES=0; no commit range: checkout is not a Git repository)
Task 3: complete (tests: `npm run test:rbac-api` → FAILURES=0; no commit range: checkout is not a Git repository)
Task 4: complete (tests: `npm run test:rbac-api` → FAILURES=0; `python scripts/check-account-flows.py` → passed against dev and production bundles; no commit range: checkout is not a Git repository)
Task 5: complete (tests: `npm run test:graph` → exact policy/privacy/localhost checks passed against dev and production bundles; `npm run test:dev` → port 5000 unused; no commit range: checkout is not a Git repository)
Task 6: complete (tests: `npm run lint`, `npx tsc --noEmit`, permissions, account-security, live API `FAILURES=0`, client, graph, dev, browser flows, and `npm run build` → passed; live API/browser/graph suites also passed against `next start`; independent review → no Critical or Important findings; no commit range: checkout is not a Git repository)
Final review: clean (independent reviewer reassessed the stale-session claim against the fresh DB user read and withdrew it).
Final: Ruling: dismissed the stale `mustChangePassword` Critical finding — `getCurrentUser()` reloads the user from the database on every protected request, and the live API test proves a pre-existing session is denied records immediately after direct reset — cost if wrong: the forced-change gate could remain stale for an already-open session.
Final: minor (deferred): broader non-consecutive live-region deduplication — consecutive duplicate status announcements are already suppressed and refreshes do not announce.
Final: minor (deferred): automatic `.env` key generation — the local `.env` already contains a valid key and setup documentation covers it.
Workspace retained because this checkout has no Git history; the ledger is the durable execution record.
