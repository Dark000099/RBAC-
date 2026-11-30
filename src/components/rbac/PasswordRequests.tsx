"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckCircle2, Clock3, KeyRound, Loader2, ShieldX, X } from "lucide-react";
import {
  generateTemporaryPassword,
  listPasswordRequests,
  rejectPasswordRequest,
} from "./api";
import type { PasswordRequest } from "./types";
import { ROLE_COLORS } from "./types";

const STATUS_LABELS: Record<PasswordRequest["status"], string> = {
  PENDING: "Pending review",
  TEMP_PASSWORD_ISSUED: "Temporary password issued",
  COMPLETED: "Completed",
  REJECTED: "Rejected",
  EXPIRED: "Expired",
};

export function PasswordRequests() {
  const [requests, setRequests] = useState<PasswordRequest[] | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [issueFor, setIssueFor] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function refresh() {
    const result = await listPasswordRequests();
    setRequests(result.data?.requests ?? []);
    if (result.error) setMessage(result.error);
  }

  useEffect(() => {
    let active = true;
    listPasswordRequests().then((result) => {
      if (!active) return;
      setRequests(result.data?.requests ?? []);
      if (result.error) setMessage(result.error);
    });
    return () => { active = false; };
  }, []);

  function announce(value: string) {
    setMessage((current) => current === value ? current : value);
  }

  async function submitIssue(
    event: React.FormEvent<HTMLFormElement>,
    request: PasswordRequest,
  ) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const temporaryPassword = String(form.get("temporaryPassword") ?? "");
    const confirmTemporaryPassword = String(form.get("confirmTemporaryPassword") ?? "");
    setWorking(request.id);
    const result = await generateTemporaryPassword(
      request.id,
      temporaryPassword,
      confirmTemporaryPassword,
    );
    setWorking(null);
    if (!result.ok) {
      announce(result.error ?? "Temporary password could not be issued.");
      return;
    }
    formElement.reset();
    setIssueFor(null);
    announce(`Temporary password issued for ${request.username}. It is available only in that user's Settings.`);
    await refresh();
  }

  async function reject(id: string, username: string) {
    setWorking(id);
    const result = await rejectPasswordRequest(id);
    setWorking(null);
    announce(result.ok
      ? `Request from ${username} rejected.`
      : result.error ?? "Request could not be rejected.");
    await refresh();
  }

  const pending = requests?.filter((request) => request.status === "PENDING") ?? [];
  const active = requests?.filter((request) => request.status === "TEMP_PASSWORD_ISSUED") ?? [];
  const history = requests?.filter(
    (request) => request.status !== "PENDING" && request.status !== "TEMP_PASSWORD_ISSUED",
  ) ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-amber-400" /> Password Requests
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Students and faculty request a reset from administrators. Enter the temporary credential here; it is delivered only in the target user's Settings.
          </p>
        </div>
        <Badge variant="outline" className="border-amber-500/30 text-amber-400">Administrator duty</Badge>
      </div>

      <div className="grid lg:grid-cols-[1.2fr_.8fr] gap-4">
        <Card className="border-border/60 bg-card/40 p-5 gap-0">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold flex items-center gap-2">
              <Clock3 className="h-4 w-4 text-amber-400" /> Pending review
            </h3>
            <Badge variant="outline">{pending.length} pending</Badge>
          </div>

          <div className="mt-4 space-y-3">
            {requests === null && <div className="py-8 text-center text-sm text-muted-foreground">Loading requests…</div>}
            {requests?.length === 0 && (
              <div className="py-8 text-center text-sm text-muted-foreground">No password requests have been submitted.</div>
            )}
            {pending.map((request) => (
              <div key={request.id} className="rounded-md border border-amber-500/25 bg-amber-500/[0.035] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-medium">{request.name}</div>
                    <div className="font-mono text-xs text-muted-foreground mt-0.5">@{request.username}</div>
                  </div>
                  <Badge variant="outline" className={ROLE_COLORS[request.role]}>{request.role}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-3">
                  Enter a temporary password for the target or reject this request. The credential is never returned to administrators.
                </p>
                {issueFor === request.id ? (
                  <form
                    onSubmit={(event) => submitIssue(event, request)}
                    className="mt-4 grid gap-3 rounded-md border border-amber-500/25 bg-background/30 p-3 sm:grid-cols-2"
                  >
                    <div className="space-y-1.5">
                      <Label htmlFor={`request-temporary-password-${request.id}`} className="text-xs font-mono">Temporary password</Label>
                      <Input
                        id={`request-temporary-password-${request.id}`}
                        name="temporaryPassword"
                        type="password"
                        autoComplete="new-password"
                        minLength={8}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`request-confirm-password-${request.id}`} className="text-xs font-mono">Confirm temporary password</Label>
                      <Input
                        id={`request-confirm-password-${request.id}`}
                        name="confirmTemporaryPassword"
                        type="password"
                        autoComplete="new-password"
                        minLength={8}
                        required
                      />
                    </div>
                    <div className="flex flex-wrap gap-2 sm:col-span-2">
                      <Button type="submit" size="sm" className="bg-amber-500 text-black hover:bg-amber-400" disabled={working === request.id}>
                        {working === request.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                        Issue temporary password
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setIssueFor(null)}>
                        <X className="h-3.5 w-3.5" /> Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap gap-2 mt-4">
                    <Button
                      type="button"
                      size="sm"
                      className="bg-amber-500 text-black hover:bg-amber-400"
                      disabled={working === request.id}
                      onClick={() => setIssueFor(request.id)}
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Enter temporary password
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={working === request.id}
                      onClick={() => reject(request.id, request.username)}
                    >
                      <ShieldX className="h-3.5 w-3.5" /> Reject request
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {active.length > 0 && (
            <div className="mt-5 border-t border-border/60 pt-4">
              <div className="text-xs font-mono text-muted-foreground mb-2">Awaiting password replacement</div>
              <div className="space-y-2">
                {active.map((request) => (
                  <div key={request.id} className="flex items-center justify-between gap-3 text-sm">
                    <span>{request.name} <span className="font-mono text-xs text-muted-foreground">@{request.username}</span></span>
                    <Badge variant="outline" className="border-amber-500/30 text-amber-400">Credential issued</Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="border-border/60 bg-card/30 p-5 gap-0">
          <h3 className="font-semibold flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Request history
          </h3>
          <p className="text-xs text-muted-foreground mt-1">Completed and rejected requests remain visible for accountability.</p>
          <div className="mt-4 divide-y divide-border/50 border-y border-border/60">
            {history.length === 0 && (
              <div className="py-8 text-center text-sm text-muted-foreground">No request history yet.</div>
            )}
            {history.map((request) => (
              <div key={request.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm truncate">{request.name}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">@{request.username}</div>
                </div>
                <Badge variant="outline">{STATUS_LABELS[request.status]}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="min-h-5 text-xs text-muted-foreground" aria-live="polite">{message}</div>
    </div>
  );
}
