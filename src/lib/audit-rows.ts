// src/lib/audit-rows.ts
// Helpers for the audit reader's paged history.

/**
 * Appends a fetched page to the rows already on screen, skipping rows that
 * are already there: the log grows between two page fetches, so an offset
 * page can repeat a row the reader has already seen.
 */
export function mergeAuditRows<T extends { id: string }>(loaded: T[], page: T[]): T[] {
  const seen = new Set(loaded.map((row) => row.id));
  return [...loaded, ...page.filter((row) => !seen.has(row.id))];
}
