// src/components/rbac/click-audit.ts
// One delegated listener records every meaningful UI click in the audit log.

"use client";

import { useEffect, useRef } from "react";
import type { Resource } from "@prisma/client";
import { resolveClickLabel, shouldIgnoreClick } from "@/lib/click-audit";

const INTERACTIVE_SELECTOR =
  'button, a[href], [role=tab], [role=checkbox], [role=switch], [role=option], [role=combobox]';
const FORM_FIELD_SELECTOR = 'input, textarea, select, [contenteditable="true"], [contenteditable=""]';

/** Which section a click belongs to, by the dashboard tab that is open. */
export const TAB_RESOURCES: Record<string, Resource> = {
  students: "STUDENTS",
  courses: "COURSES",
  matrix: "PERMISSIONS",
  audit: "AUDIT",
  accounts: "ACCOUNTS",
  portal: "ACCOUNTS",
  "password-requests": "PASSWORD_REQUESTS",
  settings: "SETTINGS",
};

export function useClickAudit(resourceFor: () => Resource) {
  const resourceRef = useRef(resourceFor);
  useEffect(() => {
    resourceRef.current = resourceFor;
  });

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target as Element | null;
      if (!target?.closest) return;

      const control = target.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
      const role = control?.getAttribute("role") ?? null;
      const insideFormField = target.closest(FORM_FIELD_SELECTOR) !== null;
      const label = resolveClickLabel({
        ariaLabel: control?.getAttribute("aria-label"),
        title: control?.getAttribute("title"),
        text: control?.textContent,
      });

      if (shouldIgnoreClick({ role, label, insideFormField, interactive: control !== null })) return;
      if (!label) return;

      const href = control?.getAttribute("href") ?? "";
      const resource =
        control?.getAttribute("data-audit-resource") ??
        (href.startsWith("/graph") ? "PERMISSIONS" : resourceRef.current());

      void fetch("/api/audit/ui", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label, resource }),
        keepalive: true,
      }).catch(() => {
        // A click must never break the UI.
      });
    }

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
}
