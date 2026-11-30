"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, X, Loader2, Table2 } from "lucide-react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { fetchPermissions, updatePermission } from "./api";
import type { Action, PermissionMatrix, Resource, Role } from "./types";
import { ROLE_COLORS } from "./types";

export function PermissionsMatrix() {
  const [matrix, setMatrix] = useState<PermissionMatrix | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const m = await fetchPermissions();
      if (alive) {
        setMatrix(m);
        setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  async function toggle(
    role: Role,
    resource: Resource,
    action: Action,
    allowed: boolean,
  ) {
    const key = `${role}:${resource}:${action}`;
    setPending(key);
    const result = await updatePermission({ role, resource, action, allowed: !allowed });
    setPending(null);
    if (!result.ok || !result.data) {
      toast.error("Permission change denied", {
        description: result.error ?? "The matrix could not be updated.",
      });
      return;
    }
    setMatrix(result.data);
    toast.success(
      `${allowed ? "Revoked" : "Granted"} ${action} on ${resource} for ${role}.`,
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading permissions matrix…
      </div>
    );
  }
  if (!matrix) {
    return <div className="text-center py-20 text-muted-foreground">Failed to load matrix.</div>;
  }

  const cellMap = new Map<string, boolean>();
  for (const c of matrix.cells) {
    cellMap.set(`${c.role}:${c.resource}:${c.action}`, c.allowed);
  }
  const modifiedKeys = new Set(
    (matrix.modified ?? []).map((c) => `${c.role}:${c.resource}:${c.action}`),
  );

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Table2 className="h-4 w-4 text-amber-400" /> Permissions Matrix
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          The single source of truth. Every cell is a{" "}
          <span className="text-emerald-400 font-mono">(role, resource, action)</span>{" "}
          triple. Empty cells are <span className="text-red-400">DENY</span> by default —
          the least-privilege principle.
        </p>
        <p className="text-xs mt-1">
          {matrix.canEdit ? (
            <span className="text-emerald-400">
              Tick a box to grant or revoke that permission — the change is stored, enforced on the
              next request, and reflected in the graph.
            </span>
          ) : (
            <span className="text-muted-foreground">
              Read-only view — only administrators can change the policy.
            </span>
          )}
        </p>
      </div>

      <Card className="border-border/60 bg-card/40 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/30">
              <tr>
                <th className="text-left px-4 py-3 font-mono uppercase text-[10px] tracking-wider text-muted-foreground border-b border-border/60">
                  Role
                </th>
                <th className="text-left px-4 py-3 font-mono uppercase text-[10px] tracking-wider text-muted-foreground border-b border-border/60">
                  Resource
                </th>
                {matrix.actions.map((a) => (
                  <th key={a} className="px-3 py-3 text-center font-mono uppercase text-[10px] tracking-wider text-muted-foreground border-b border-border/60">
                    {matrix.labels.actions[a]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.roles.flatMap((role) =>
                matrix.resources.map((resource) => (
                  <tr key={`${role}-${resource}`} className="border-b border-border/30 last:border-0 hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <Badge variant="outline" className={ROLE_COLORS[role]}>{role}</Badge>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span className="font-mono text-muted-foreground">{resource}</span>
                      <div className="text-[11px] text-muted-foreground/70 mt-0.5">
                        {matrix.labels.resources[resource]}
                      </div>
                    </td>
                    {matrix.actions.map((a) => {
                      const allowed = cellMap.get(`${role}:${resource}:${a}`) ?? false;
                      const key = `${role}:${resource}:${a}`;
                      const busy = pending === key;
                      const modified = modifiedKeys.has(key);
                      return (
                        <td key={a} className="px-3 py-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <Checkbox
                              checked={allowed}
                              disabled={!matrix.canEdit || pending !== null}
                              onCheckedChange={() => toggle(role, resource, a, allowed)}
                              aria-label={`${role} ${matrix.labels.actions[a]} on ${matrix.labels.resources[resource]}`}
                              title={
                                matrix.canEdit
                                  ? `${allowed ? "Revoke" : "Grant"} ${matrix.labels.actions[a]} on ${matrix.labels.resources[resource]} for ${role}`
                                  : allowed
                                    ? "ALLOW"
                                    : "DENY (least privilege)"
                              }
                              className="size-5"
                            />
                            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
                            {modified && (
                              <span
                                className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400"
                                title="Changed from the built-in baseline"
                              />
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid sm:grid-cols-3 gap-3 text-xs">
        <Card className="border-border/60 bg-card/40 p-3">
          <div className="flex items-center gap-2 text-emerald-400 mb-1">
            <Check className="h-4 w-4" /> ALLOW
          </div>
          <p className="text-muted-foreground">
            Role explicitly holds this permission in <span className="font-mono">PERMISSIONS_MATRIX</span>.
          </p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-3">
          <div className="flex items-center gap-2 text-red-400 mb-1">
            <X className="h-4 w-4" /> DENY
          </div>
          <p className="text-muted-foreground">
            Permission is not granted. Default-deny — least privilege.
          </p>
        </Card>
        <Card className="border-border/60 bg-card/40 p-3">
          <div className="flex items-center gap-2 text-amber-400 mb-1">
            <Table2 className="h-4 w-4" /> Verification
          </div>
          <p className="text-muted-foreground">
            The matrix is checked server-side on every request, never trusted from the client.
            Edits are stored as overrides on the built-in baseline and audited.
          </p>
        </Card>
      </div>
    </div>
  );
}
