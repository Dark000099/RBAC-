"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyRound, Loader2, LockKeyhole, Settings2, ShieldAlert } from "lucide-react";
import { changePassword, createPasswordRequest, fetchSettings } from "./api";
import type { SettingsData, User } from "./types";
import { ROLE_COLORS } from "./types";

export function Settings({ user }: { user: User }) {
  const router = useRouter();
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function refresh() {
    const result = await fetchSettings();
    if (result.data) setSettings(result.data);
    if (result.error) setError(result.error);
  }

  useEffect(() => {
    let active = true;
    fetchSettings().then((result) => {
      if (!active) return;
      if (result.data) setSettings(result.data);
      if (result.error) setError(result.error);
    });
    return () => { active = false; };
  }, []);

  function announce(value: string) {
    setMessage((current) => current === value ? current : value);
  }

  async function requestReset() {
    setWorking("request");
    setError("");
    const result = await createPasswordRequest();
    setWorking(null);
    if (!result.ok) {
      setError(result.error ?? "Password reset request could not be submitted.");
      return;
    }
    announce("Password reset request sent to administrators.");
    await refresh();
  }

  async function submitPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setWorking("password");
    setError("");
    const form = new FormData(formElement);
    const result = await changePassword({
      currentPassword: String(form.get("currentPassword") ?? ""),
      newPassword: String(form.get("newPassword") ?? ""),
      confirmPassword: String(form.get("confirmPassword") ?? ""),
    });
    setWorking(null);
    if (!result.ok) {
      setError(result.error ?? "Password could not be changed.");
      return;
    }
    formElement.reset();
    announce("Password updated.");
    await refresh();
    router.refresh();
  }

  const requests = settings?.requests ?? [];
  const activeRequest = requests.find(
    (request) => request.status === "PENDING" || request.status === "TEMP_PASSWORD_ISSUED",
  );
  const forced = user.mustChangePassword || settings?.user.mustChangePassword === true;
  const canRequestReset = user.role === "STUDENT" || user.role === "FACULTY";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-emerald-400" /> Settings
          </h2>
          <p className="text-sm text-muted-foreground mt-1">Manage your own credentials and recovery state.</p>
        </div>
        <Badge variant="outline" className={ROLE_COLORS[user.role]}>{user.role}</Badge>
      </div>

      {forced && (
        <div className="flex items-start gap-3 rounded-md border border-amber-500/40 bg-amber-500/[0.07] px-4 py-3 text-sm text-amber-200">
          <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0 text-amber-400" />
          <div>
            <div className="font-medium">Password change required</div>
            <p className="text-xs text-amber-200/75 mt-0.5">Change your temporary password before accessing the rest of the app.</p>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-[.9fr_1.1fr] gap-4">
        <Card className="border-border/60 bg-card/40 p-5 gap-0">
          <h3 className="font-semibold flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-amber-400" /> Password recovery
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            {canRequestReset
              ? "Requests go only to administrators. No recipient is selected."
              : "An administrator-issued temporary password appears here when your account is reset."}
          </p>

          {canRequestReset && (
            <Button
              type="button"
              variant="outline"
              className="mt-4"
              disabled={working === "request" || Boolean(activeRequest)}
              onClick={requestReset}
            >
              {working === "request" && <Loader2 className="h-4 w-4 animate-spin" />}
              {activeRequest ? "Request already active" : "Request password reset"}
            </Button>
          )}

          {settings?.temporaryPassword && (
            <div className="mt-4 rounded-md border border-dashed border-amber-500/50 bg-amber-500/[0.06] p-4">
              <div className="text-xs text-amber-300">Temporary password</div>
              <div className="font-mono text-sm text-amber-100 mt-1 break-all">{settings.temporaryPassword}</div>
              <p className="text-[11px] text-amber-200/65 mt-2">Use this as the current password, then choose a permanent replacement. Your existing password still works until you set a new one.</p>
            </div>
          )}

          <div className="mt-5 border-t border-border/60 pt-4">
            <div className="text-xs font-mono text-muted-foreground mb-2">Recovery history</div>
            <div className="space-y-2">
              {requests.length === 0 && (
                <div className="text-sm text-muted-foreground">No password requests.</div>
              )}
              {requests.map((request) => (
                <div key={request.id} className="flex items-center justify-between gap-3 text-sm">
                  <span>{new Date(request.requestedAt).toLocaleDateString()}</span>
                  <Badge variant="outline">{request.status.replaceAll("_", " ")}</Badge>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="border-border/60 bg-card/40 p-5 gap-0">
          <h3 className="font-semibold flex items-center gap-2">
            <LockKeyhole className="h-4 w-4 text-emerald-400" /> Change password
          </h3>
          <p className="text-xs text-muted-foreground mt-1">Use your current or temporary password to choose a permanent replacement.</p>
          <form onSubmit={submitPassword} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="current-password" className="text-xs font-mono">Current password</Label>
              <Input id="current-password" name="currentPassword" type="password" autoComplete="current-password" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-password" className="text-xs font-mono">New password</Label>
              <Input id="new-password" name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-password" className="text-xs font-mono">Confirm new password</Label>
              <Input id="confirm-password" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required />
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-4">
              <span className="text-xs text-muted-foreground">8-128 characters. It must differ from your current password.</span>
              <Button type="submit" disabled={working === "password"} className="bg-emerald-500 text-black hover:bg-emerald-400">
                {working === "password" && <Loader2 className="h-4 w-4 animate-spin" />}
                Update password
              </Button>
            </div>
          </form>
        </Card>
      </div>

      <div className="grid sm:grid-cols-2 gap-3 text-xs">
        <div className="rounded-md border border-border/60 bg-card/30 px-4 py-3">
          <div className="text-muted-foreground">Signed-in identity</div>
          <div className="font-medium mt-1">{settings?.user.name ?? user.name}</div>
          <div className="font-mono text-muted-foreground mt-0.5">@{settings?.user.username ?? user.username}</div>
        </div>
        <div className="rounded-md border border-border/60 bg-card/30 px-4 py-3">
          <div className="text-muted-foreground">Account status</div>
          <div className="font-medium mt-1">Active</div>
          <div className="text-muted-foreground mt-0.5">Only administrators can deactivate this identity.</div>
        </div>
      </div>

      <div className="min-h-5 text-xs" aria-live="polite">
        {message && <span className="text-emerald-400">{message}</span>}
        {error && <span className="text-red-400 ml-2">{error}</span>}
      </div>
    </div>
  );
}
