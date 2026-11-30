"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  BookOpen,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Network,
  ScrollText,
  Settings2,
  ShieldCheck,
  Table2,
  Terminal,
  UserRoundCog,
  Users,
} from "lucide-react";
import { logout as apiLogout } from "./api";
import { TAB_RESOURCES, useClickAudit } from "./click-audit";
import type { User, Role, Action, Resource } from "./types";
import { ROLE_COLORS } from "./types";
import { StudentsTab } from "./StudentsTab";
import { CoursesTab } from "./CoursesTab";
import { PermissionsMatrix } from "./PermissionsMatrix";
import { AuditLog } from "./AuditLog";
import { AdminPortal } from "./AdminPortal";
import { AdminAccounts } from "./AdminAccounts";
import { PasswordRequests as PasswordRequestsPanel } from "./PasswordRequests";
import { Settings } from "./Settings";

interface Props {
  user: User;
}

const ROLE_TAGLINE: Record<Role, string> = {
  ADMIN: "Full records, account, recovery, Matrix, and Audit access.",
  FACULTY: "View + Add + Edit records only — no Delete.",
  STUDENT: "View-only records + own password recovery.",
};

export function Dashboard({ user }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState(
    user.mustChangePassword ? "settings" : user.role === "ADMIN" ? "portal" : "students",
  );

  function can(action: Action, resource: Resource): boolean {
    return user.permissions[resource]?.includes(action) ?? false;
  }

  const tabResource = TAB_RESOURCES[tab] ?? TAB_RESOURCES.audit;
  useClickAudit(() => tabResource);

  async function handleLogout() {
    await apiLogout();
    router.refresh();
  }

  const forced = user.mustChangePassword;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border/60 bg-card/40 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2 text-emerald-400">
              <Terminal className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">
                RBAC Simulator
                <span className="text-muted-foreground font-normal hidden sm:inline"> · Activity 4</span>
              </div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                Cryptography & Network Security PBL
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Button variant="ghost" size="sm" asChild>
              <a href="/graph" aria-label="3D Policy Graph">
                <Network className="h-4 w-4" />
                <span className="hidden md:inline">3D Policy Graph</span>
                <span className="md:hidden">Graph</span>
              </a>
            </Button>
            <div className="hidden lg:flex flex-col items-end">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">{user.name}</span>
                <Badge variant="outline" className={ROLE_COLORS[user.role]}>{user.role}</Badge>
              </div>
              <div className="text-[10px] text-muted-foreground">{ROLE_TAGLINE[user.role]}</div>
            </div>
            <Button variant="outline" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4 mr-1" /> Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
        {!forced && (
          <Card className="border-border/60 bg-card/40 p-4">
            <div className="flex flex-wrap items-center gap-4 justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-md bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                  <ShieldCheck className="h-5 w-5 text-emerald-400" />
                </div>
                <div>
                  <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                    Authenticated as
                  </div>
                  <div className="text-sm font-semibold flex items-center gap-2">
                    {user.name}
                    <span className="font-mono text-xs text-muted-foreground">@{user.username}</span>
                    <Badge variant="outline" className={ROLE_COLORS[user.role]}>{user.role}</Badge>
                  </div>
                </div>
              </div>
              <div className="text-xs text-muted-foreground max-w-md text-right">
                <span className="font-mono text-emerald-400">Authenticated</span> ≠ <span className="font-mono text-amber-400">Authorized</span>.
                Your role decides which actions the server will actually perform.
              </div>
            </div>
          </Card>
        )}

        <Tabs value={tab} onValueChange={setTab} className="space-y-4">
          <TabsList className="bg-card/40 border border-border/60 p-1 h-auto flex-wrap">
            {!forced && can("VIEW", "ACCOUNTS") && (
              <TabsTrigger value="portal" data-audit-resource="ACCOUNTS" className="data-[state=active]:bg-emerald-500/15 data-[state=active]:text-emerald-400 gap-1.5">
                <LayoutDashboard className="h-4 w-4" /> Admin Portal
              </TabsTrigger>
            )}
            {!forced && (
              <TabsTrigger value="students" data-audit-resource="STUDENTS" className="data-[state=active]:bg-emerald-500/15 data-[state=active]:text-emerald-400 gap-1.5">
                <Users className="h-4 w-4" /> Students
              </TabsTrigger>
            )}
            {!forced && (
              <TabsTrigger value="courses" data-audit-resource="COURSES" className="data-[state=active]:bg-emerald-500/15 data-[state=active]:text-emerald-400 gap-1.5">
                <BookOpen className="h-4 w-4" /> Courses
              </TabsTrigger>
            )}
            {!forced && can("VIEW", "PERMISSIONS") && (
              <TabsTrigger value="matrix" data-audit-resource="PERMISSIONS" className="data-[state=active]:bg-emerald-500/15 data-[state=active]:text-emerald-400 gap-1.5">
                <Table2 className="h-4 w-4" /> Matrix
              </TabsTrigger>
            )}
            {!forced && can("VIEW", "AUDIT") && (
              <TabsTrigger value="audit" data-audit-resource="AUDIT" className="data-[state=active]:bg-emerald-500/15 data-[state=active]:text-emerald-400 gap-1.5">
                <ScrollText className="h-4 w-4" /> Audit Log
              </TabsTrigger>
            )}
            {!forced && can("VIEW", "ACCOUNTS") && (
              <TabsTrigger value="accounts" data-audit-resource="ACCOUNTS" className="data-[state=active]:bg-emerald-500/15 data-[state=active]:text-emerald-400 gap-1.5">
                <UserRoundCog className="h-4 w-4" /> Admin Accounts
              </TabsTrigger>
            )}
            {!forced && user.role === "ADMIN" && can("VIEW", "PASSWORD_REQUESTS") && (
              <TabsTrigger value="password-requests" data-audit-resource="PASSWORD_REQUESTS" className="data-[state=active]:bg-amber-500/15 data-[state=active]:text-amber-400 gap-1.5">
                <KeyRound className="h-4 w-4" /> Password Requests
              </TabsTrigger>
            )}
            {can("VIEW", "SETTINGS") && (
              <TabsTrigger value="settings" data-audit-resource="SETTINGS" className="data-[state=active]:bg-emerald-500/15 data-[state=active]:text-emerald-400 gap-1.5">
                <Settings2 className="h-4 w-4" /> Settings
              </TabsTrigger>
            )}
          </TabsList>

          {!forced && can("VIEW", "ACCOUNTS") && (
            <TabsContent value="portal" className="m-0">
              <AdminPortal onNavigate={setTab} />
            </TabsContent>
          )}
          {!forced && (
            <TabsContent value="students" className="m-0">
              <StudentsTab
                user={user}
                canAdd={can("ADD", "STUDENTS")}
                canEdit={can("EDIT", "STUDENTS")}
                canDelete={can("DELETE", "STUDENTS")}
              />
            </TabsContent>
          )}
          {!forced && (
            <TabsContent value="courses" className="m-0">
              <CoursesTab
                user={user}
                canAdd={can("ADD", "COURSES")}
                canEdit={can("EDIT", "COURSES")}
                canDelete={can("DELETE", "COURSES")}
              />
            </TabsContent>
          )}
          {!forced && can("VIEW", "PERMISSIONS") && (
            <TabsContent value="matrix" className="m-0">
              <PermissionsMatrix />
            </TabsContent>
          )}
          {!forced && can("VIEW", "AUDIT") && (
            <TabsContent value="audit" className="m-0">
              <AuditLog />
            </TabsContent>
          )}
          {!forced && can("VIEW", "ACCOUNTS") && (
            <TabsContent value="accounts" className="m-0">
              <AdminAccounts />
            </TabsContent>
          )}
          {!forced && user.role === "ADMIN" && can("VIEW", "PASSWORD_REQUESTS") && (
            <TabsContent value="password-requests" className="m-0">
              <PasswordRequestsPanel />
            </TabsContent>
          )}
          {can("VIEW", "SETTINGS") && (
            <TabsContent value="settings" className="m-0">
              <Settings user={user} />
            </TabsContent>
          )}
        </Tabs>
      </main>

      <footer className="border-t border-border/60 bg-card/30 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono">{"// RBAC simulator — teaching tool for Activity 4"}</span>
          <span className="font-mono">Subject: Cryptography & Network Security</span>
        </div>
      </footer>
    </div>
  );
}
