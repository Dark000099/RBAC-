import assert from "node:assert/strict";
import {
  ALL_ACTIONS,
  ALL_RESOURCES,
  ALL_ROLES,
  PERMISSIONS_MATRIX,
  checkPermission,
} from "../src/lib/rbac.ts";

const expectedMatrix = {
  ADMIN: {
    STUDENTS: ["VIEW", "ADD", "EDIT", "DELETE"],
    COURSES: ["VIEW", "ADD", "EDIT", "DELETE"],
    PERMISSIONS: ["VIEW"],
    AUDIT: ["VIEW"],
    ACCOUNTS: ["VIEW", "ADD", "EDIT"],
    PASSWORD_REQUESTS: ["VIEW", "EDIT"],
    SETTINGS: ["VIEW", "EDIT"],
  },
  FACULTY: {
    STUDENTS: ["VIEW", "ADD", "EDIT"],
    COURSES: ["VIEW", "ADD", "EDIT"],
    PASSWORD_REQUESTS: ["ADD"],
    SETTINGS: ["VIEW", "EDIT"],
  },
  STUDENT: {
    STUDENTS: ["VIEW"],
    COURSES: ["VIEW"],
    PASSWORD_REQUESTS: ["VIEW", "ADD"],
    SETTINGS: ["VIEW", "EDIT"],
  },
};

assert.deepEqual(PERMISSIONS_MATRIX, expectedMatrix);
assert.deepEqual(ALL_ROLES, ["ADMIN", "FACULTY", "STUDENT"]);
assert.deepEqual(ALL_RESOURCES, [
  "STUDENTS",
  "COURSES",
  "PERMISSIONS",
  "AUDIT",
  "ACCOUNTS",
  "PASSWORD_REQUESTS",
  "SETTINGS",
]);
assert.deepEqual(ALL_ACTIONS, ["VIEW", "ADD", "EDIT", "DELETE"]);

const cells = ALL_ROLES.flatMap((role) =>
  ALL_RESOURCES.flatMap((resource) =>
    ALL_ACTIONS.map((action) => ({ role, resource, action })),
  ),
);
assert.equal(cells.length, 84);
assert.equal(
  cells.filter(({ role, resource, action }) => checkPermission(role, action, resource).allowed).length,
  32,
);
assert.equal(checkPermission("UNKNOWN", "VIEW", "STUDENTS").allowed, false);
assert.equal(checkPermission("ADMIN", "DELETE", "ACCOOUNTS").allowed, false);
assert.equal(checkPermission("FACULTY", "VIEW", "ACCOUNTS").allowed, false);
assert.equal(checkPermission("FACULTY", "ADD", "PASSWORD_REQUESTS").allowed, true);
assert.equal(checkPermission("FACULTY", "VIEW", "PASSWORD_REQUESTS").allowed, false);
assert.equal(checkPermission("STUDENT", "ADD", "PASSWORD_REQUESTS").allowed, true);
assert.equal(checkPermission("STUDENT", "VIEW", "SETTINGS").allowed, true);

console.log("Role permissions match the approved 84-cell policy.");
