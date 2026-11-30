import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

process.env.APP_ENCRYPTION_KEY = "a".repeat(64);

const passwords = await import("../src/lib/passwords.ts").catch(() => null);
assert.ok(passwords, "src/lib/passwords.ts must export credential helpers");
assert.equal(typeof passwords.hashPassword, "function");
assert.equal(typeof passwords.verifyPassword, "function");
assert.equal(typeof passwords.normalizeUsername, "function");
assert.equal(typeof passwords.validateUsername, "function");
assert.equal(typeof passwords.validatePassword, "function");

const temporaryPasswords = await import("../src/lib/temporary-passwords.ts").catch(() => null);
assert.ok(temporaryPasswords, "src/lib/temporary-passwords.ts must export temporary-password helpers");
assert.equal(typeof temporaryPasswords.encryptTemporaryPassword, "function");
assert.equal(typeof temporaryPasswords.decryptTemporaryPassword, "function");

assert.equal(passwords.normalizeUsername("  Alice.Admin  "), "alice.admin");
for (const username of ["admin", "admin2", "a.b_c-d"]) {
  assert.equal(passwords.validateUsername(username), null, `${username} should be valid`);
}
for (const username of ["", "ab", "1admin", "admin user", "admin@example", "a".repeat(33)]) {
  assert.ok(passwords.validateUsername(username), `${username} should be invalid`);
}
assert.equal(passwords.validatePassword("valid-password"), null);
assert.ok(passwords.validatePassword("short"));
assert.ok(passwords.validatePassword("x".repeat(129)));

const firstHash = await passwords.hashPassword("valid-password");
const secondHash = await passwords.hashPassword("valid-password");
assert.match(firstHash, /^scrypt\$/);
assert.notEqual(firstHash, secondHash, "scrypt hashes must use a random salt");
assert.deepEqual(await passwords.verifyPassword("valid-password", firstHash), {
  valid: true,
  needsRehash: false,
});
assert.deepEqual(await passwords.verifyPassword("wrong-password", firstHash), {
  valid: false,
  needsRehash: false,
});

const legacyHash = createHash("sha256").update("legacy-password").digest("hex");
assert.deepEqual(await passwords.verifyPassword("legacy-password", legacyHash), {
  valid: true,
  needsRehash: true,
});

const temporaryPassword = "AdminEnteredTemp123!";
const encrypted = temporaryPasswords.encryptTemporaryPassword(temporaryPassword);
assert.notEqual(encrypted, temporaryPassword);
assert.equal(temporaryPasswords.decryptTemporaryPassword(encrypted), temporaryPassword);
assert.throws(() => temporaryPasswords.decryptTemporaryPassword(`${encrypted.slice(0, -1)}x`), /decrypt|temporary password/i);

const schema = await readFile(new URL("../prisma/schema.prisma", import.meta.url), "utf8");
assert.match(schema, /enum\s+Role\s*{[^}]*\bFACULTY\b[^}]*}/s);
assert.doesNotMatch(schema, /\bTEACHER\b/);
assert.match(schema, /enum\s+AccountStatus\s*{[^}]*\bACTIVE\b[^}]*\bDEACTIVATED\b[^}]*}/s);
assert.match(schema, /enum\s+PasswordRequestStatus\s*{[^}]*\bPENDING\b[^}]*\bTEMP_PASSWORD_ISSUED\b[^}]*\bCOMPLETED\b[^}]*\bREJECTED\b[^}]*\bEXPIRED\b[^}]*}/s);
assert.match(schema, /enum\s+PasswordRequestSource\s*{[^}]*\bSTUDENT\b[^}]*\bFACULTY\b[^}]*\bADMIN\b[^}]*}/s);
assert.match(schema, /model\s+User\s*{[^}]*\bstatus\s+AccountStatus\b[^}]*\bmustChangePassword\s+Boolean\b[^}]*}/s);
assert.match(schema, /model\s+PasswordRequest\s*{[^}]*\bactiveKey\s+String\?\s+@unique\b[^}]*\btemporaryPasswordHash\s+String\?/s);

console.log("Account credential and schema security checks passed.");
