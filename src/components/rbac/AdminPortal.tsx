"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ArrowRight,
  ArrowUpRight,
  Fingerprint,
  KeyRound,
  Network,
  ShieldCheck,
  UserRoundCog,
} from "lucide-react";
import { listAccounts, listPasswordRequests } from "./api";
import type { Account, PasswordRequest } from "./types";

interface Props {
  onNavigate: (tab: string) => void;
}

export function AdminPortal({ onNavigate }: Props) {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [requests, setRequests] = useState<PasswordRequest[] | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([listAccounts(), listPasswordRequests()]).then(([accountResult, requestResult]) => {
      if (!active) return;
      setAccounts(accountResult.data?.accounts ?? []);
      setRequests(requestResult.data?.requests ?? []);
    });
    return () => { active = false; };
  }, []);

  const activeAccounts = accounts?.filter((account) => account.status === "ACTIVE") ?? [];
  const count = (role: Account["role"]) =>
    accounts === null ? "—" : activeAccounts.filter((account) => account.role === role).length;
  const pendingRequests = requests?.filter(
    (request) => request.status === "PENDING" || request.status === "TEMP_PASSWORD_ISSUED",
  ).length ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" /> Admin Portal
          </h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            One control plane for identity ownership, credential recovery, policy oversight, and audit accountability.
          </p>
        </div>
        <Badge variant="outline" className="border-emerald-500/30 text-emerald-400">
          Server-enforced · default deny
        </Badge>
      </div>

      <div className="grid lg:grid-cols-[1.25fr_.75fr] gap-4">
        <Card className="border-border/60 bg-card/40 p-5 gap-0">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-semibold flex items-center gap-2">
                <Fingerprint className="h-4 w-4 text-sky-400" /> Access posture
              </h3>
              <p className="text-xs text-muted-foreground mt-1">Active identities across the current role policy.</p>
            </div>
            <Badge variant="outline">Live</Badge>
          </div>

          <div className="mt-6 grid grid-cols-3 border-y border-border/60">
            <div className="py-4 pr-4">
              <div className="font-mono text-3xl text-red-400">{count("ADMIN")}</div>
              <div className="text-xs text-muted-foreground mt-1">Administrators</div>
            </div>
            <div className="py-4 px-4 border-x border-border/60">
              <div className="font-mono text-3xl text-amber-400">{count("FACULTY")}</div>
              <div className="text-xs text-muted-foreground mt-1">Faculty</div>
            </div>
            <div className="py-4 pl-4">
              <div className="font-mono text-3xl text-emerald-400">{count("STUDENT")}</div>
              <div className="text-xs text-muted-foreground mt-1">Students</div>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-3 text-sm text-muted-foreground">
            <Network className="h-4 w-4 mt-0.5 text-emerald-400 shrink-0" />
            <p>
              Faculty can view, add, and edit academic records. Delete and every account duty stay with administrators.
            </p>
          </div>
        </Card>

        <Card className="border-amber-500/20 bg-amber-500/[0.035] p-5 gap-0">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-semibold flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-amber-400" /> Administrative duties
              </h3>
              <p className="text-xs text-muted-foreground mt-1">Work waiting for an administrator.</p>
            </div>
            <span className="font-mono text-2xl text-amber-400">{requests === null ? "—" : pendingRequests}</span>
          </div>

          <div className="mt-5 space-y-2">
            <button
              type="button"
              onClick={() => onNavigate("password-requests")}
              className="group w-full flex items-center justify-between rounded-md border border-border/60 bg-background/40 px-4 py-3 text-left hover:border-amber-500/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <span>
                <span className="block text-sm font-medium">Password requests</span>
                <span className="text-xs text-muted-foreground">Issue credentials or reject pending requests</span>
              </span>
              <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-amber-400" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate("accounts")}
              className="group w-full flex items-center justify-between rounded-md border border-border/60 bg-background/40 px-4 py-3 text-left hover:border-emerald-500/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <span>
                <span className="block text-sm font-medium">User accounts</span>
                <span className="text-xs text-muted-foreground">Create, activate, deactivate, or reset access</span>
              </span>
              <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-emerald-400" />
            </button>
          </div>
        </Card>
      </div>

      <Card className="border-sky-500/20 bg-card/30 p-0 gap-0 overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border/60 px-5 py-4">
          <div>
            <h3 className="font-semibold flex items-center gap-2">
              <Network className="h-4 w-4 text-sky-400" /> Live policy lattice
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Explore all 84 role, resource, and action decisions directly in the portal.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <a href="/graph">
              Open 3D Policy Graph <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </Button>
        </div>
        <iframe
          src="/graph?embed=1"
          title="Interactive 3D RBAC permission lattice"
          className="block h-[560px] w-full border-0 bg-background"
        />
      </Card>

      <Card className="border-border/60 bg-card/30 p-5 gap-0">
        <div className="flex items-center gap-2">
          <UserRoundCog className="h-4 w-4 text-sky-400" />
          <h3 className="font-semibold">Owner control checklist</h3>
        </div>
        <div className="mt-4 grid md:grid-cols-2 border-t border-border/60">
          {[
            ["Identity ownership", "Create named accounts, assign least-privilege roles, and deactivate stale access without deleting history."],
            ["Credential recovery", "Review student and faculty requests, issue one-time credentials, and require immediate replacement."],
            ["Policy oversight", "Keep every unlisted role, resource, and action denied by the canonical matrix."],
            ["Accountability", "Trace account lifecycle, recovery decisions, and password changes through the audit log."],
          ].map(([title, detail], index) => (
            <div
              key={title}
              className={`py-4 ${index % 2 === 0 ? "md:pr-6" : "md:pl-6 md:border-l"} ${index < 2 ? "border-b md:border-b-0" : ""} border-border/60`}
            >
              <div className="text-sm font-medium">{title}</div>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{detail}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
