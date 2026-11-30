# SDD ledger — plan: docs/superpowers/plans/2026-11-26-rbac-performance-3d-graph.md

Pre-flight: no shared interfaces between Task 1 startup and Task 2 graph.
Workspace: working in place because this checkout is not a Git repository; no commits or worktree possible.
Task 1: complete (tests: client unavailable-server check + live RBAC API check → 0 failures)
Task 2: complete (tests: graph contract + headless Chrome → 0 failures, 0 browser errors)
Task 3: complete (tests: lint + tsc + policy/client/graph/API suites + production build + two headless-browser flows → all passed)
Task 3: Ruling: fix the two repository-wide lint failures — the user asked for project improvements and these were the only remaining quality-gate failures — cost if wrong: two small unused UI hook fixes
Task 1: Ruling: include client login network-failure handling — the user explicitly reported mid-session server restarts, so a failed request must show an error instead of hanging — cost if wrong: one small helper and regression test
