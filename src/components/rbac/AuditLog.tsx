"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Table, TableHeader, TableRow, TableHead, TableBody, TableCell,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  RefreshCw, Loader2, CheckCircle2, XCircle, Shield, MousePointerClick, History,
} from "lucide-react";
import { fetchAuditLog } from "./api";
import { mergeAuditRows } from "@/lib/audit-rows";
import type { AuditEntry, AuditFilters } from "./types";
import { ROLE_COLORS, VERDICT_STYLES, ACTION_STYLES, AUDIT_RESOURCES } from "./types";

const PAGE_SIZE = 200;

const EVENT_TYPES: { value: string; label: string }[] = [
  { value: "ALL", label: "All events" },
  { value: "SECURITY", label: "Security events only" },
  { value: "LOGIN", label: "Login" },
  { value: "LOGOUT", label: "Logout" },
  { value: "VIEW", label: "View" },
  { value: "ADD", label: "Add" },
  { value: "EDIT", label: "Edit" },
  { value: "DELETE", label: "Delete" },
  { value: "CLICK", label: "Click" },
];

function fmtTime(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function AuditLog() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [stats, setStats] = useState({ total: 0, allow: 0, deny: 0 });
  const [loading, setLoading] = useState(true);
  const [newCount, setNewCount] = useState(0);
  const [filters, setFilters] = useState<AuditFilters>({
    q: "", user: "", action: "ALL", resource: "ALL", verdict: "ALL",
  });
  const [qInput, setQInput] = useState("");
  const [userInput, setUserInput] = useState("");
  const headId = useRef<string | null | undefined>(undefined);
  const loaded = useRef<AuditEntry[]>([]);
  const historyLoaded = useRef(false);
  const filtersRef = useRef(filters);
  const firstFilterRun = useRef(true);
  const requestIdRef = useRef(0);
  const viewportRef = useRef<HTMLDivElement>(null);

  const filterKey = JSON.stringify(filters);

  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  // Text filters settle before they are sent; dropdowns apply immediately.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) =>
        prev.q === qInput && prev.user === userInput
          ? prev
          : { ...prev, q: qInput, user: userInput },
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [qInput, userInput]);

  const load = useCallback(async (append: boolean) => {
    const requestId = ++requestIdRef.current;
    try {
      const res = await fetchAuditLog(PAGE_SIZE, {
        ...filtersRef.current,
        offset: append ? loaded.current.length : 0,
      });
      if (requestId !== requestIdRef.current) return; // a newer request won
      if (res.ok && res.logs) {
        const previousTop = loaded.current[0]?.id;
        const page = res.logs;
        const next = append ? mergeAuditRows(loaded.current, page) : page;
        loaded.current = next;
        setLogs(next);
        if (typeof res.total === "number") {
          setStats({
            total: res.total,
            allow: res.allow ?? 0,
            deny: res.deny ?? 0,
          });
        }
        if (!append) {
          const nextTop = next[0]?.id;
          if (previousTop && nextTop && previousTop !== nextTop) {
            const index = next.findIndex((entry) => entry.id === previousTop);
            const added = index === -1 ? next.length : index;
            const atTop = (viewportRef.current?.scrollTop ?? 0) <= 4;
            if (!atTop) setNewCount(added);
          }
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  function jumpToNewest() {
    viewportRef.current?.scrollTo({ top: 0 });
    setNewCount(0);
    historyLoaded.current = false;
    void load(false);
  }

  // Poll the newest event id; reload the list only when something changed.
  const poll = useCallback(async () => {
    try {
      const res = await fetch("/api/audit/head", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.id === headId.current) return;
        headId.current = data.id;
      }
      // The head route is only an optimisation: when it is unavailable the
      // list still refreshes, so the tab never sits on "Loading…".
      if (historyLoaded.current) {
        // History is on screen: count what is new instead of replacing it.
        const fresh = await fetchAuditLog(PAGE_SIZE, filtersRef.current);
        if (fresh.ok && fresh.logs) {
          const index = fresh.logs.findIndex((entry) => entry.id === loaded.current[0]?.id);
          setNewCount(index === -1 ? fresh.logs.length : index);
        }
        return;
      }
      await load(false);
    } catch {
      // keep the last known list
    }
  }, [load]);

  async function refresh() {
    setLoading(true);
    historyLoaded.current = false;
    await load(false);
  }

  function loadOlder() {
    historyLoaded.current = true;
    void load(true);
  }

  // A filter change starts a new trail at the newest window.
  useEffect(() => {
    if (firstFilterRun.current) {
      firstFilterRun.current = false;
      return;
    }
    historyLoaded.current = false;
    setNewCount(0);
    setLogs([]);
    loaded.current = [];
    void load(false);
  }, [filterKey, load]);

  useEffect(() => {
    let cancelled = false;
    const safePoll = async () => {
      if (!cancelled) await poll();
    };
    safePoll();
    const timer = setInterval(safePoll, 3000);
    window.addEventListener("focus", safePoll);
    document.addEventListener("visibilitychange", safePoll);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", safePoll);
      document.removeEventListener("visibilitychange", safePoll);
    };
  }, [poll]);

  const counts = {
    total: stats.total,
    allow: stats.allow,
    deny: stats.deny,
  };

  const allLoaded = logs.length >= stats.total;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Shield className="h-4 w-4 text-sky-400" /> Audit Log
            <Badge variant="outline" className="border-emerald-500/30 text-emerald-400">
              Live
            </Badge>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Every authentication attempt, every access decision, and every meaningful UI action
            — allowed, denied, or simply performed — is recorded here.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          <span className="ml-1">Refresh</span>
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Total events" value={counts.total} tone="muted" />
        <StatCard label="Allowed" value={counts.allow} tone="emerald" icon={<CheckCircle2 className="h-3.5 w-3.5" />} />
        <StatCard label="Denied" value={counts.deny} tone="red" icon={<XCircle className="h-3.5 w-3.5" />} />
      </div>

      {/* Filters */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <Input
          value={qInput}
          onChange={(event) => setQInput(event.target.value)}
          placeholder="Search user, reason, resource…"
          className="font-mono text-xs"
          aria-label="Search audit events"
        />
        <Input
          value={userInput}
          onChange={(event) => setUserInput(event.target.value)}
          placeholder="Filter by username"
          className="font-mono text-xs"
          aria-label="Filter by username"
        />
        <Select
          value={filters.action}
          onValueChange={(value) => setFilters((prev) => ({ ...prev, action: value }))}
        >
          <SelectTrigger className="w-full" aria-label="Event type">
            <SelectValue placeholder="Event type" />
          </SelectTrigger>
          <SelectContent>
            {EVENT_TYPES.map((type) => (
              <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filters.resource}
          onValueChange={(value) => setFilters((prev) => ({ ...prev, resource: value }))}
        >
          <SelectTrigger className="w-full" aria-label="Resource">
            <SelectValue placeholder="All resources" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All resources</SelectItem>
            {AUDIT_RESOURCES.map((item) => (
              <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Verdict */}
      <div className="flex gap-1 border-b border-border/60">
        {(["ALL", "ALLOW", "DENY"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilters((prev) => ({ ...prev, verdict: f }))}
            className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider transition-colors border-b-2 ${
              filters.verdict === f
                ? "border-emerald-500 text-emerald-400"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="relative rounded-lg border border-border/60 overflow-hidden">
        {newCount > 0 && (
          <button
            type="button"
            onClick={jumpToNewest}
            className="absolute right-4 top-3 z-10 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs text-emerald-400 backdrop-blur hover:bg-emerald-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            {newCount} new {newCount === 1 ? "event" : "events"} — jump to newest
          </button>
        )}
        <ScrollArea className="h-[480px]" viewportRef={viewportRef}>
          <Table>
            <TableHeader className="bg-muted/30 sticky top-0">
              <TableRow className="border-border/60 hover:bg-transparent">
                <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Timestamp</TableHead>
                <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">User</TableHead>
                <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Role</TableHead>
                <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Action</TableHead>
                <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Resource</TableHead>
                <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Verdict</TableHead>
                <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-10">
                    {loading ? "Loading…" : "No events match this filter."}
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((l) => (
                  <TableRow key={l.id} className="border-border/40 hover:bg-muted/20">
                    <TableCell className="font-mono text-xs whitespace-nowrap">{fmtTime(l.timestamp)}</TableCell>
                    <TableCell className="font-mono text-xs">{l.username}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={l.role ? ROLE_COLORS[l.role] : "bg-muted text-muted-foreground border-border"}>
                        {l.role ?? "UNKNOWN"}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-amber-400">
                      {l.reason.startsWith("POLICY EDIT") ? (
                        <Badge variant="outline" className="border-amber-500/40 text-amber-400">
                          POLICY
                        </Badge>
                      ) : l.action === "CLICK" ? (
                        <Badge variant="outline" className={ACTION_STYLES.CLICK}>
                          <MousePointerClick className="h-3 w-3" /> Click
                        </Badge>
                      ) : (
                        l.action
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{l.resource}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={VERDICT_STYLES[l.verdict]}>{l.verdict}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-md">
                      <span className="line-clamp-2 font-mono">{l.reason}</span>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </ScrollArea>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] text-muted-foreground">
          Counts cover every event matching the filters; the table shows the latest {logs.length}.
        </p>
        <Button variant="outline" size="sm" onClick={loadOlder} disabled={loading || allLoaded}>
          <History className="h-4 w-4" /> Load older
        </Button>
      </div>
    </div>
  );
}

function StatCard({ label, value, tone, icon }: { label: string; value: number; tone: "muted" | "emerald" | "red"; icon?: React.ReactNode }) {
  const cls = tone === "emerald" ? "text-emerald-400" : tone === "red" ? "text-red-400" : "text-muted-foreground";
  return (
    <div className="rounded-lg border border-border/60 bg-card/40 p-3">
      <div className={`text-xs font-mono uppercase tracking-wider flex items-center gap-1 ${cls}`}>
        {icon}{label}
      </div>
      <div className={`text-2xl font-bold font-mono-num mt-1 ${cls}`}>{value}</div>
    </div>
  );
}
