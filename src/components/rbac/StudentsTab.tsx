"use client";

import { useEffect, useState } from "react";
import {
  Table, TableHeader, TableRow, TableHead, TableBody, TableCell,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Plus, Pencil, Trash2, Eye, EyeOff, RefreshCw, Loader2, ShieldAlert, ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import {
  listStudents, createStudent, updateStudent, deleteStudent,
} from "./api";
import type { Student, User } from "./types";
import { ROLE_COLORS } from "./types";

interface Props {
  user: User;
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

const EMPTY: Partial<Student> = {
  rollNo: "", name: "", course: "", year: 1, grade: "-",
};

export function StudentsTab({ user, canAdd, canEdit, canDelete }: Props) {
  const [rows, setRows] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState<Partial<Student>>(EMPTY);
  const [submitting, setSubmitting] = useState(false);

  async function refresh() {
    setLoading(true);
    setError(null);
    const res = await listStudents();
    if (res.ok && res.students) {
      setRows(res.students);
      setError(null);
    } else {
      setError(res.error ?? "Failed to load students.");
      setRows([]);
    }
    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await listStudents();
      if (cancelled) return;
      if (res.ok && res.students) {
        setRows(res.students);
        setError(null);
      } else {
        setError(res.error ?? "Failed to load students.");
        setRows([]);
      }
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  function openAdd() {
    setEditing(null);
    setForm(EMPTY);
    setDialogOpen(true);
  }
  function openEdit(s: Student) {
    setEditing(s);
    setForm({ rollNo: s.rollNo, name: s.name, course: s.course, year: s.year, grade: s.grade });
    setDialogOpen(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    if (editing) {
      const res = await updateStudent(editing.id, form);
      if (res.ok) {
        toast.success("Student record updated.", { description: res.student?.name });
        setDialogOpen(false);
        refresh();
      } else {
        toast.error("Edit denied by RBAC", { description: res.error });
      }
    } else {
      const res = await createStudent(form);
      if (res.ok) {
        toast.success("Student record added.", { description: res.student?.rollNo });
        setDialogOpen(false);
        refresh();
      } else {
        toast.error("Add denied by RBAC", { description: res.error });
      }
    }
    setSubmitting(false);
  }

  async function remove(s: Student) {
    if (!confirm(`Delete student "${s.name}" (${s.rollNo})?`)) return;
    const res = await deleteStudent(s.id);
    if (res.ok) {
      toast.success("Student record deleted.", { description: s.rollNo });
      refresh();
    } else {
      toast.error("Delete denied by RBAC", { description: res.error });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Student Records</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            <span className="font-mono uppercase">{rows.length}</span> records ·
            signed in as{" "}
            <Badge variant="outline" className={ROLE_COLORS[user.role] + " ml-1"}>
              {user.role}
            </Badge>
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            <span className="ml-1">Refresh</span>
          </Button>
          {canAdd ? (
            <Button size="sm" onClick={openAdd} className="bg-emerald-500 text-black hover:bg-emerald-400">
              <Plus className="h-4 w-4 mr-1" /> Add student
            </Button>
          ) : (
            <Button size="sm" disabled title={user.role + " lacks ADD on STUDENTS"}>
              <Plus className="h-4 w-4 mr-1" /> Add student
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400 flex items-start gap-2">
          <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" />
          <div>
            <div className="font-mono uppercase text-[10px] tracking-wider mb-0.5">Access Denied</div>
            {error}
          </div>
        </div>
      )}

      <div className="rounded-lg border border-border/60 overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/30">
            <TableRow className="border-border/60 hover:bg-transparent">
              <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Roll No</TableHead>
              <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Name</TableHead>
              <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Course</TableHead>
              <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Year</TableHead>
              <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Grade</TableHead>
              <TableHead className="text-right font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-10">Loading…</TableCell></TableRow>
            ) : rows.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-10">No student records.</TableCell></TableRow>
            ) : (
              rows.map((s) => (
                <TableRow key={s.id} className="border-border/40 hover:bg-muted/20">
                  <TableCell className="font-mono text-sm">{s.rollNo}</TableCell>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{s.course}</TableCell>
                  <TableCell className="font-mono-num text-sm">{s.year}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-mono">{s.grade}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex gap-1">
                      <ActionButton
                        label="Edit" icon={<Pencil className="h-3.5 w-3.5" />}
                        allowed={canEdit}
                        onClick={() => openEdit(s)}
                        role={user.role}
                      />
                      <ActionButton
                        label="Delete" icon={<Trash2 className="h-3.5 w-3.5" />}
                        allowed={canDelete}
                        onClick={() => remove(s)}
                        role={user.role}
                        danger
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Add / Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="bg-card border-border/70">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {editing ? <Pencil className="h-4 w-4 text-amber-400" /> : <Plus className="h-4 w-4 text-emerald-400" />}
              {editing ? "Edit student record" : "Add student record"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              The server will re-check your role&apos;s permissions before saving.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Roll No">
                <Input value={form.rollNo ?? ""} onChange={(e) => setForm({ ...form, rollNo: e.target.value })} className="font-mono bg-input/60" required />
              </Field>
              <Field label="Name">
                <Input value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value })} className="bg-input/60" required />
              </Field>
              <Field label="Course">
                <Input value={form.course ?? ""} onChange={(e) => setForm({ ...form, course: e.target.value })} className="bg-input/60" required />
              </Field>
              <Field label="Year">
                <Input type="number" min={1} max={6} value={form.year ?? 1} onChange={(e) => setForm({ ...form, year: Number(e.target.value) })} className="font-mono-num bg-input/60" required />
              </Field>
              <Field label="Grade">
                <Input value={form.grade ?? ""} onChange={(e) => setForm({ ...form, grade: e.target.value })} className="font-mono bg-input/60" />
              </Field>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting} className="bg-emerald-500 text-black hover:bg-emerald-400">
                {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                {editing ? "Save changes" : "Add record"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-mono uppercase text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function ActionButton({
  label, icon, allowed, onClick, role, danger,
}: {
  label: string;
  icon: React.ReactNode;
  allowed: boolean;
  onClick: () => void;
  role: string;
  danger?: boolean;
}) {
  if (allowed) {
    return (
      <Button size="sm" variant="ghost"
        onClick={onClick}
        className={danger ? "text-red-400 hover:text-red-300 hover:bg-red-500/10" : "text-amber-400 hover:text-amber-300 hover:bg-amber-500/10"}
        title={label}
      >
        {icon}
        <span className="sr-only">{label}</span>
      </Button>
    );
  }
  // Disabled — show why
  return (
    <Button size="sm" variant="ghost" disabled
      className="text-muted-foreground/40 cursor-not-allowed"
      title={`DENIED — ${role} lacks ${label.toUpperCase()} permission (least privilege)`}
    >
      {icon}
      <span className="sr-only">{label} (denied)</span>
    </Button>
  );
}
