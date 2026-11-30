// src/lib/click-audit.ts
// Pure rules for deciding which UI clicks deserve an audit row.
// The DOM work lives in src/components/rbac/click-audit.ts.

export const MAX_CLICK_LABEL_LENGTH = 80;

const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F]/g;
const IGNORED_LABELS = new Set(["×", "sign out"]);
const IGNORED_LABEL_PREFIXES = ["cancel", "close", "dismiss"];

/** Control characters stripped, whitespace collapsed, trimmed, capped at 80. */
export function normalizeClickLabel(value: string): string {
  return value
    .replace(CONTROL_CHARACTERS, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_CLICK_LABEL_LENGTH);
}

/** First non-empty of aria-label, then title, then visible text. */
export function resolveClickLabel(candidates: {
  ariaLabel?: string | null;
  title?: string | null;
  text?: string | null;
}): string | null {
  for (const candidate of [candidates.ariaLabel, candidates.title, candidates.text]) {
    if (typeof candidate !== "string") continue;
    const normalized = normalizeClickLabel(candidate);
    if (normalized) return normalized;
  }
  return null;
}

/** Dismiss controls and sign-out are never click events of their own. */
export function isIgnoredClickLabel(label: string): boolean {
  const normalized = normalizeClickLabel(label).toLowerCase();
  if (IGNORED_LABELS.has(normalized)) return true;
  return IGNORED_LABEL_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

/**
 * A click is worth recording when it hit a real control that the user chose
 * from: a button, a link, a tab, a toggle, or a dropdown option.
 */
export function shouldIgnoreClick(input: {
  role: string | null;
  label: string | null;
  insideFormField: boolean;
  interactive: boolean;
}): boolean {
  if (input.role === "option") return false; // the chosen dropdown value
  if (input.insideFormField) return true; // typing, not clicking
  if (!input.interactive) return true; // plain text is not a click
  if (input.role === "combobox") return true; // opening a dropdown is not a choice
  if (input.label && isIgnoredClickLabel(input.label)) return true;
  return false;
}
