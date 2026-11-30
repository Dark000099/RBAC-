# SDD ledger — plan: docs/superpowers/plans/2026-11-30-audit-log-completeness.md

Workspace: .superpowers/sdd/2026-11-30-audit-log-completeness/ (no git repo — commit steps replaced by verification commands)

Pre-flight shared interfaces:
- Task 1 produces `Action.CLICK` + `ACTION_LABELS.CLICK`; Task 3 consumes `Action.CLICK` in the click endpoint; Task 5 consumes `Action.CLICK` for the `SECURITY` filter. Consistent.
- Task 3 produces `POST /api/audit/ui`; Task 2 (client hook) posts to it. Task 2 is implemented before Task 3, so the hook's POST fails silently until Task 3 lands — by design (fire-and-forget, failures swallowed).
- Task 5 produces the filtered `GET /api/audit`; Task 6 consumes it via `fetchAuditLog(200, filters)`. Consistent.
- Task 4 (graph row) and Task 5 (filters) both touch `AuditLog` rows; Task 4's row is `VIEW`/`PERMISSIONS` and is visible under the `SECURITY` filter. Consistent.

Task 1: complete (tests: npm run test:client → "The CLICK action exists and is labelled."; npm run test:permissions → 84-cell policy; npm run test:graph → graph payload assertions pass; AuditLog row count 5803 before and after db push)
Task 1: Ruling: `prisma db push` reported "already in sync" and did not touch the table — SQLite stores Prisma enums as TEXT without a CHECK constraint, so the CLICK enum needs only a client regeneration; the DB backup at C:\Users\hp\AppData\Local\Temp\opencode\dev.db.bak was kept as a safety net — cost if wrong: none observed, row count unchanged

Task 2: complete (tests: npm run test:client → "Click capture records meaningful controls and skips the rest."; npm run lint → clean; npm run build → compiled)
Task 2: Ruling: the react-hooks lint rule forbids writing a ref during render, so the latest `resourceFor` is copied into the ref inside an effect instead of in the render body — cost if wrong: a click fired in the same tick as a tab switch is attributed to the previous tab

Task 3: complete (tests: npm run test:rbac-api → FAILURES=0)
Task 4: complete (tests: npm run test:rbac-api → FAILURES=0, "graph page writes one row" and "graph page names the actor" pass)
Task 4: Ruling: the graph HTML route writes the row after the localhost check, so a non-local request is refused without leaving a row — cost if wrong: a remote probe of /graph leaves no trace in the trail

Task 5: complete (tests: npm run test:rbac-api → FAILURES=0)
Task 5: Ruling: Prisma rejects `contains` on the enum `resource` column ("Unknown argument `contains`"), so the text search matches resources by enum value (case-insensitive substring over the enum names) instead of a SQL LIKE on the column — cost if wrong: a search term that is a substring of a resource name matches that resource; a term matching only part of the stored enum text in another case does not

Task 6: complete (tests: npm run test:client → "The audit reader filters and pages on the server."; npm run lint → clean; npm run build → compiled)
Task 6: Ruling: the plan's static source check for the filter plumbing was replaced by a behavioural test that captures the URL `fetchAuditLog` requests, and the static check was kept only for the component's internals — cost if wrong: none, the behavioural assertion is strictly stronger
Task 2: follow-up Ruling: importing the `Resource` enum as a runtime value from @prisma/client in a client component pulled the whole Prisma client (199 KB) into the browser bundle; the client code now uses the enum's string values with a type-only import — cost if wrong: none, the client bundle no longer contains Prisma

Task 7: complete (tests: npm run test:permissions → 84-cell policy; npm run test:graph → graph assertions; npm run test:account-security → credential checks passed; npm run test:rbac-api → FAILURES=0; npm run test:client → all client assertions; npm run lint → clean; npm run build → compiled)

Final review: subagent reviewer (fresh context) read the spec, plan and every changed file and probed the running server. No Critical findings. Five Important findings and nine Minor findings.
Final: fixed "Load older repeats rows" — mergeAuditRows(loaded.current, page) now merges the page, test "Paged history never repeats a row" RED→GREEN, suite 5/5
Final: fixed "the tab never loads when the head route fails" — the poll now refreshes the list even when /api/audit/head is unavailable, and loading is cleared in a finally, static assertion in check-rbac-client.mjs RED→GREEN
Final: fixed "a late poll response undoes a filter change" — a monotonically increasing request id drops superseded responses, static assertion RED→GREEN
Final: fixed "dropdown choices are never recorded" — the event-type and resource filters now use the project's Radix Select, so the chosen option (role=option) is captured while the trigger (role=combobox) stays ignored, static assertion RED→GREEN
Final: fixed "a tab-switch click is filed under the tab left behind" — every TabsTrigger carries data-audit-resource and the hook prefers it, static assertion RED→GREEN
Final: fixed minor "Cancel reset is recorded" — dismiss labels now match by prefix (cancel/close/dismiss), unit test RED→GREEN
Final: fixed minor "contenteditable=false treated as a field" — the selector now matches contenteditable="true" and contenteditable="" only
Final: fixed minor "label cap untested end to end" — the API suite asserts the stored reason is the 80-character stripped label
Final: minor (deferred): the "N new events" badge is shown even when the list was already replaced — the badge doubles as the shortcut to the rows above the viewport, as designed
Final: minor (deferred): the new-event count saturates at the page size when more than 200 rows arrive
Final: minor (deferred): every click adds a CLICK row and the reload it triggers adds a VIEW/AUDIT row, so the trail grows two rows per click
Final: minor (deferred): the delegated DOM adapter has no automated test — the project has no DOM test harness and adding one would add dependencies
Final: minor (deferred): the account form's native role <select> still fires no click event, so choosing a role there is not recorded; the spec keeps native form fields out of the trail
