import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { login, fetchAuditLog } from "../src/components/rbac/api.ts";
import { Action } from "@prisma/client";
import { ACTION_LABELS } from "../src/lib/rbac.ts";

const originalFetch = globalThis.fetch;
globalThis.fetch = async () => {
  throw new Error("connection refused");
};

let result;
try {
  result = await login("admin", "admin123");
} catch {
  // The regression is that the helper throws instead of returning a UI error.
} finally {
  globalThis.fetch = originalFetch;
}

assert.deepEqual(result, {
  ok: false,
  error: "Unable to reach the server. Check that the app is running and try again.",
});

console.log("Client requests handle an unavailable server.");

// The audit log records UI clicks as a first-class action.
assert.equal(Action.CLICK, "CLICK");
assert.equal(ACTION_LABELS.CLICK, "Click");
console.log("The CLICK action exists and is labelled.");

// Click capture decides what is worth recording, before anything is sent.
const {
  normalizeClickLabel,
  resolveClickLabel,
  isIgnoredClickLabel,
  shouldIgnoreClick,
} = await import("../src/lib/click-audit.ts");

assert.equal(normalizeClickLabel("  Add\n student  "), "Add student");
assert.equal(normalizeClickLabel("a".repeat(120)).length, 80);
assert.equal(resolveClickLabel({ ariaLabel: "Add student", title: "t", text: "x" }), "Add student");
assert.equal(resolveClickLabel({ title: "Refresh" }), "Refresh");
assert.equal(resolveClickLabel({ text: "Edit" }), "Edit");
assert.equal(resolveClickLabel({ ariaLabel: "  ", title: null, text: null }), null);
assert.equal(isIgnoredClickLabel("Cancel"), true);
assert.equal(isIgnoredClickLabel("Cancel reset"), true);
assert.equal(isIgnoredClickLabel("Close"), true);
assert.equal(isIgnoredClickLabel("Dismiss"), true);
assert.equal(isIgnoredClickLabel("×"), true);
assert.equal(isIgnoredClickLabel("Sign out"), true);
assert.equal(isIgnoredClickLabel("Add student"), false);
assert.equal(
  shouldIgnoreClick({ role: "option", label: "Student Records", insideFormField: false, interactive: true }),
  false,
);
assert.equal(
  shouldIgnoreClick({ role: "combobox", label: "Select resource", insideFormField: false, interactive: true }),
  true,
);
assert.equal(
  shouldIgnoreClick({ role: null, label: "Add student", insideFormField: true, interactive: true }),
  true,
);
assert.equal(
  shouldIgnoreClick({ role: null, label: "plain text", insideFormField: false, interactive: false }),
  true,
);
assert.equal(
  shouldIgnoreClick({ role: null, label: "Add student", insideFormField: false, interactive: true }),
  false,
);
console.log("Click capture records meaningful controls and skips the rest.");

// The audit reader sends every filter to the server.
let capturedUrl = "";
globalThis.fetch = async (url) => {
  capturedUrl = String(url);
  return new Response(JSON.stringify({ ok: true, logs: [], total: 0, allow: 0, deny: 0 }), {
    headers: { "content-type": "application/json" },
  });
};
await fetchAuditLog(200, {
  q: "Add student",
  user: "admin",
  action: "CLICK",
  resource: "STUDENTS",
  verdict: "ALLOW",
  offset: 20,
});
globalThis.fetch = originalFetch;
assert.ok(capturedUrl.includes("limit=200"), capturedUrl);
assert.ok(capturedUrl.includes("q=Add+student") || capturedUrl.includes("q=Add%20student"), capturedUrl);
assert.ok(capturedUrl.includes("user=admin"), capturedUrl);
assert.ok(capturedUrl.includes("action=CLICK"), capturedUrl);
assert.ok(capturedUrl.includes("resource=STUDENTS"), capturedUrl);
assert.ok(capturedUrl.includes("verdict=ALLOW"), capturedUrl);
assert.ok(capturedUrl.includes("offset=20"), capturedUrl);

// The component drives the server-side filters and pages through history.
const auditSource = await readFile(new URL("../src/components/rbac/AuditLog.tsx", import.meta.url), "utf8");
for (const needle of [
  "fetchAuditLog(PAGE_SIZE,",
  "filtersRef",
  "historyLoaded",
  "offset:",
  "mergeAuditRows(loaded.current",
  "requestId",
  "finally",
  "SelectTrigger",
]) {
  assert.ok(auditSource.includes(needle), `AuditLog.tsx must use ${needle}`);
}

// The click hook reads the resource off the control, not off the tab left behind.
const hookSource = await readFile(new URL("../src/components/rbac/click-audit.ts", import.meta.url), "utf8");
assert.ok(hookSource.includes("data-audit-resource"), "the click hook must read data-audit-resource");
console.log("The audit reader filters and pages on the server.");

// Paging must not repeat a row when the log grows between two page fetches.
const { mergeAuditRows } = await import("../src/lib/audit-rows.ts");
assert.deepEqual(
  mergeAuditRows([{ id: "a" }, { id: "b" }], [{ id: "b" }, { id: "c" }]),
  [{ id: "a" }, { id: "b" }, { id: "c" }],
);
assert.deepEqual(mergeAuditRows([], [{ id: "a" }]), [{ id: "a" }]);
console.log("Paged history never repeats a row.");
