"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Lock, Terminal, Loader2 } from "lucide-react";
import { login } from "./api";
import type { Role } from "./types";
import { ROLE_COLORS } from "./types";

const DEMO_ACCOUNTS: Array<{ username: string; password: string; role: Role; name: string }> = [
  { username: "admin", password: "admin123", role: "ADMIN", name: "Alice Administrator" },
  { username: "admin2", password: "admin321", role: "ADMIN", name: "Second Administrator" },
  { username: "faculty", password: "faculty123", role: "FACULTY", name: "Prof. Tanvir Kumar" },
  { username: "student", password: "student123", role: "STUDENT", name: "Riya Sharma" },
];

const ROLE_TAGLINE: Record<Role, string> = {
  ADMIN: "Full records, accounts, recovery, Matrix, and Audit access",
  FACULTY: "View + Add + Edit records only",
  STUDENT: "View-only records + own password recovery",
};

export function LoginCard() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await login(username.trim(), password);
    setLoading(false);
    if (res.ok && res.user) {
      router.refresh();
    } else {
      setError(res.error ?? "Login failed.");
    }
  }

  function quickFill(u: string, p: string) {
    setUsername(u);
    setPassword(p);
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-5xl grid lg:grid-cols-[1.1fr_1fr] gap-6 items-center">
        {/* Left — identity / pitch */}
        <Card className="border-border/80 bg-card/60 backdrop-blur-sm overflow-hidden">
          <CardHeader className="space-y-3 pb-4">
            <div className="flex items-center gap-2 text-emerald-400">
              <Terminal className="h-5 w-5" />
              <span className="font-mono text-xs tracking-wider uppercase">{"// activity 4"}</span>
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight">
              Role-Based Access Control
              <span className="text-emerald-400"> Simulator</span>
            </CardTitle>
            <CardDescription className="text-muted-foreground text-sm leading-relaxed">
              A teaching simulator for the{" "}
              <span className="text-foreground">Cryptography &amp; Network Security</span>{" "}
              PBL. Three roles, two resource tables, four actions, and a strict
              permissions matrix. Every protected request is checked against the
              matrix, and each decision is written to the audit log.
            </CardDescription>
            <div className="flex flex-wrap gap-2 pt-1">
              <Badge variant="outline" className="border-emerald-500/30 text-emerald-400">
                Authentication
              </Badge>
              <Badge variant="outline" className="border-amber-500/30 text-amber-400">
                Authorization
              </Badge>
              <Badge variant="outline" className="border-sky-500/30 text-sky-400">
                Least Privilege
              </Badge>
              <Badge variant="outline" className="border-fuchsia-500/30 text-fuchsia-400">
                Audit Trail
              </Badge>
            </div>
          </CardHeader>
        </Card>

        {/* Right — login form */}
        <Card className="border-border/80 bg-card/60 backdrop-blur-sm">
          <CardHeader>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Lock className="h-4 w-4" />
              <span className="font-mono text-xs uppercase tracking-wider">authenticate</span>
            </div>
            <CardTitle className="text-lg">Sign in</CardTitle>
            <CardDescription className="text-xs">
              Identity is verified first; access is decided later.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={submit} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="u" className="text-xs font-mono uppercase text-muted-foreground">
                  username
                </Label>
                <Input
                  id="u"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin / admin2 / faculty / student"
                  className="bg-input/60 border-border/60 font-mono"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p" className="text-xs font-mono uppercase text-muted-foreground">
                  password
                </Label>
                <Input
                  id="p"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="bg-input/60 border-border/60 font-mono"
                  required
                />
              </div>

              {error && (
                <div className="text-xs text-red-400 border border-red-500/30 bg-red-500/10 rounded-md px-3 py-2 font-mono">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-emerald-500 text-black hover:bg-emerald-400 font-medium"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Authenticating…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4 mr-2" /> Sign in
                  </>
                )}
              </Button>
            </form>

            <div className="border-t border-border/60 pt-4 space-y-2">
              <div className="text-xs font-mono uppercase text-muted-foreground tracking-wider">
                demo accounts — click to fill
              </div>
              <div className="grid gap-2">
                {DEMO_ACCOUNTS.map((a) => (
                  <button
                    key={a.username}
                    type="button"
                    onClick={() => quickFill(a.username, a.password)}
                    className="text-left rounded-md border border-border/60 bg-secondary/40 hover:bg-secondary/70 px-3 py-2 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className={ROLE_COLORS[a.role]}>
                          {a.role}
                        </Badge>
                        <span className="text-sm font-medium">{a.name}</span>
                      </div>
                      <span className="font-mono text-xs text-muted-foreground">
                        {a.username} / {a.password}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">{ROLE_TAGLINE[a.role]}</div>
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
