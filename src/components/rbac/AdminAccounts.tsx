"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyRound, Loader2, Plus, Power, UserRoundCog, X } from "lucide-react";
import {
  createAccount,
  listAccounts,
  resetAccountPassword,
  setAccountStatus,
} from "./api";
import type { Account } from "./types";
import { ROLE_COLORS } from "./types";

export function AdminAccounts() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function refresh() {
    const result = await listAccounts();
    setAccounts(result.data?.accounts ?? []);
    if (result.error) setMessage(result.error);
  }

  useEffect(() => {
    let active = true;
    listAccounts().then((result) => {
      if (!active) return;
      setAccounts(result.data?.accounts ?? []);
      if (result.error) setMessage(result.error);
    });
    return () => { active = false; };
  }, []);

  function announce(value: string) {
    setMessage((current) => current === value ? current : value);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setWorking("create");
    const form = new FormData(formElement);
    const result = await createAccount({
      username: String(form.get("username") ?? ""),
      name: String(form.get("name") ?? ""),
      role: String(form.get("role") ?? "STUDENT"),
      password: String(form.get("password") ?? ""),
    });
    setWorking(null);
    if (!result.ok) {
      announce(result.error ?? "Account could not be created.");
      return;
    }
    formElement.reset();
    setShowCreate(false);
    announce("Account created. The initial password must be changed at first sign-in.");
    await refresh();
  }

  async function toggleStatus(account: Account) {
    const next = account.status === "ACTIVE" ? "DEACTIVATED" : "ACTIVE";
    setWorking(account.id);
    const result = await setAccountStatus(account.id, next);
    setWorking(null);
    if (!result.ok) {
      announce(result.error ?? "Account status could not be changed.");
      return;
    }
    announce(`${account.username} is now ${next === "ACTIVE" ? "active" : "deactivated"}.`);
    await refresh();
  }

  function openReset(account: Account) {
    setResetFor(account.id);
    announce(`Enter a temporary password for ${account.username}.`);
  }

  async function submitReset(
    event: React.FormEvent<HTMLFormElement>,
    account: Account,
  ) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const temporaryPassword = String(form.get("temporaryPassword") ?? "");
    const confirmTemporaryPassword = String(form.get("confirmTemporaryPassword") ?? "");
    setWorking(account.id);
    const result = await resetAccountPassword(
      account.id,
      temporaryPassword,
      confirmTemporaryPassword,
    );
    setWorking(null);
    if (!result.ok) {
      announce(result.error ?? "Temporary password could not be issued.");
      return;
    }
    formElement.reset();
    setResetFor(null);
    announce(`Temporary password issued for ${account.username}. It is available only in that user's Settings, and their existing password still works until they set a new one.`);
    await refresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <UserRoundCog className="h-5 w-5 text-emerald-400" /> Admin Accounts
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Create identities, assign least-privilege roles, and deactivate stale access without deleting history.
          </p>
        </div>
        <Button
          type="button"
          className="bg-emerald-500 text-black hover:bg-emerald-400"
          onClick={() => setShowCreate((visible) => !visible)}
        >
          {showCreate ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showCreate ? "Cancel" : "Create account"}
        </Button>
      </div>

      {showCreate && (
        <Card className="border-emerald-500/20 bg-emerald-500/[0.025] p-5 gap-0">
          <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="account-username" className="text-xs font-mono">Username</Label>
              <Input id="account-username" name="username" autoComplete="off" placeholder="firstname.lastname" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="account-name" className="text-xs font-mono">Display name</Label>
              <Input id="account-name" name="name" placeholder="Full name" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="account-role" className="text-xs font-mono">Role</Label>
              <select
                id="account-role"
                name="role"
                className="h-9 w-full rounded-md border border-input bg-input/30 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                defaultValue="STUDENT"
              >
                <option value="ADMIN">Admin</option>
                <option value="FACULTY">Faculty</option>
                <option value="STUDENT">Student</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="account-password" className="text-xs font-mono">Initial password</Label>
              <Input id="account-password" name="password" type="password" autoComplete="new-password" minLength={8} required />
            </div>
            <div className="md:col-span-2 flex items-center justify-between gap-4 border-t border-border/60 pt-4">
              <p className="text-xs text-muted-foreground">The user must replace this password at first sign-in.</p>
              <Button type="submit" disabled={working === "create"} className="bg-emerald-500 text-black hover:bg-emerald-400">
                {working === "create" && <Loader2 className="h-4 w-4 animate-spin" />}
                Create account
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="border-border/60 bg-card/40 p-0 gap-0 overflow-hidden">
        <div className="flex items-center justify-between border-b border-border/60 px-5 py-4">
          <div>
            <h3 className="font-semibold">User accounts</h3>
            <p className="text-xs text-muted-foreground mt-0.5">Credential values are never returned by this list.</p>
          </div>
          <Badge variant="outline">{accounts?.length ?? "…"} accounts</Badge>
        </div>
        <div className="hidden md:grid grid-cols-[1.2fr_.7fr_.7fr_.7fr_auto] gap-3 border-b border-border/60 px-5 py-2 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
          <span>Account</span>
          <span>Role</span>
          <span>Status</span>
          <span>Created</span>
          <span className="text-right">Actions</span>
        </div>
        <div className="divide-y divide-border/50">
          {accounts === null && (
            <div className="py-10 text-center text-sm text-muted-foreground">Loading accounts…</div>
          )}
          {accounts?.length === 0 && (
            <div className="py-10 text-center text-sm text-muted-foreground">No accounts found.</div>
          )}
          {accounts?.map((account) => (
            <div key={account.id} className="grid gap-3 px-5 py-4 md:grid-cols-[1.2fr_.7fr_.7fr_.7fr_auto] md:items-center">
              <div className="min-w-0">
                <div className="font-medium truncate">{account.name}</div>
                <div className="font-mono text-xs text-muted-foreground">@{account.username}</div>
              </div>
              <div>
                <Badge variant="outline" className={ROLE_COLORS[account.role]}>{account.role}</Badge>
              </div>
              <div>
                <Badge variant="outline" className={account.status === "ACTIVE"
                  ? "border-emerald-500/30 text-emerald-400"
                  : "border-red-500/30 text-red-400"}>
                  {account.status === "ACTIVE" ? "Active" : "Deactivated"}
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground">
                <span className="md:hidden">Created </span>
                {new Date(account.createdAt).toLocaleDateString()}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                {resetFor === account.id ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => setResetFor(null)}>
                    <X className="h-3.5 w-3.5" /> Cancel reset
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={working === account.id}
                      onClick={() => openReset(account)}
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Reset password
                    </Button>
                    <Button
                      type="button"
                      variant={account.status === "ACTIVE" ? "destructive" : "outline"}
                      size="sm"
                      disabled={working === account.id}
                      onClick={() => toggleStatus(account)}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {account.status === "ACTIVE" ? "Deactivate" : "Reactivate"}
                    </Button>
                  </>
                )}
              </div>
              {resetFor === account.id && (
                <form
                  onSubmit={(event) => submitReset(event, account)}
                  className="md:col-span-5 grid gap-3 rounded-md border border-amber-500/25 bg-amber-500/[0.035] p-4 md:grid-cols-[1fr_1fr_auto] md:items-end"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor={`temporary-password-${account.id}`} className="text-xs font-mono">Temporary password</Label>
                    <Input
                      id={`temporary-password-${account.id}`}
                      name="temporaryPassword"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`confirm-temporary-password-${account.id}`} className="text-xs font-mono">Confirm temporary password</Label>
                    <Input
                      id={`confirm-temporary-password-${account.id}`}
                      name="confirmTemporaryPassword"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                  </div>
                  <Button type="submit" disabled={working === account.id} className="bg-amber-500 text-black hover:bg-amber-400">
                    {working === account.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                    Issue temporary password
                  </Button>
                </form>
              )}
            </div>
          ))}
        </div>
      </Card>

      <div className="min-h-5 text-xs text-muted-foreground" aria-live="polite">{message}</div>
    </div>
  );
}
