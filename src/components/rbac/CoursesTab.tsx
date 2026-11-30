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
  Plus, Pencil, Trash2, RefreshCw, Loader2,
} from "lucide-react";
import { toast } from "sonner";
import {
  listCourses, createCourse, updateCourse, deleteCourse,
} from "./api";
import type { Course, User } from "./types";
import { ROLE_COLORS } from "./types";

interface Props {
  user: User;
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

const EMPTY: Partial<Course> = { code: "", title: "", instructor: "", credits: 3 };

export function CoursesTab({ user, canAdd, canEdit, canDelete }: Props) {
  const [rows, setRows] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [form, setForm] = useState<Partial<Course>>(EMPTY);
  const [submitting, setSubmitting] = useState(false);

  async function refresh() {
    setLoading(true);
    setError(null);
    const res = await listCourses();
    if (res.ok && res.courses) {
      setRows(res.courses);
      setError(null);
    } else {
      setError(res.error ?? "Failed to load courses.");
      setRows([]);
    }
    setLoading(false);
  }
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await listCourses();
      if (cancelled) return;
      if (res.ok && res.courses) {
        setRows(res.courses);
        setError(null);
      } else {
        setError(res.error ?? "Failed to load courses.");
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
  function openEdit(c: Course) {
    setEditing(c);
    setForm({ code: c.code, title: c.title, instructor: c.instructor, credits: c.credits });
    setDialogOpen(true);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    if (editing) {
      const res = await updateCourse(editing.id, form);
      if (res.ok) {
        toast.success("Course updated.", { description: res.course?.code });
        setDialogOpen(false);
        refresh();
      } else {
        toast.error("Edit denied by RBAC", { description: res.error });
      }
    } else {
      const res = await createCourse(form);
      if (res.ok) {
        toast.success("Course added.", { description: res.course?.code });
        setDialogOpen(false);
        refresh();
      } else {
        toast.error("Add denied by RBAC", { description: res.error });
      }
    }
    setSubmitting(false);
  }
  async function remove(c: Course) {
    if (!confirm(`Delete course "${c.title}" (${c.code})?`)) return;
    const res = await deleteCourse(c.id);
    if (res.ok) {
      toast.success("Course deleted.", { description: c.code });
      refresh();
    } else {
      toast.error("Delete denied by RBAC", { description: res.error });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Course Records</h2>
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
              <Plus className="h-4 w-4 mr-1" /> Add course
            </Button>
          ) : (
            <Button size="sm" disabled title={user.role + " lacks ADD on COURSES"}>
              <Plus className="h-4 w-4 mr-1" /> Add course
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
          {error}
        </div>
      )}

      <div className="rounded-lg border border-border/60 overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/30">
            <TableRow className="border-border/60 hover:bg-transparent">
              <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Code</TableHead>
              <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Title</TableHead>
              <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Instructor</TableHead>
              <TableHead className="font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Credits</TableHead>
              <TableHead className="text-right font-mono uppercase text-[10px] tracking-wider text-muted-foreground">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-10">Loading…</TableCell></TableRow>
            ) : rows.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-10">No course records.</TableCell></TableRow>
            ) : (
              rows.map((c) => (
                <TableRow key={c.id} className="border-border/40 hover:bg-muted/20">
                  <TableCell className="font-mono text-sm text-emerald-400">{c.code}</TableCell>
                  <TableCell className="font-medium">{c.title}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{c.instructor}</TableCell>
                  <TableCell className="font-mono-num text-sm">{c.credits}</TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex gap-1">
                      <Button size="sm" variant="ghost"
                        disabled={!canEdit}
                        onClick={() => canEdit && openEdit(c)}
                        className={canEdit ? "text-amber-400 hover:text-amber-300 hover:bg-amber-500/10" : "text-muted-foreground/40 cursor-not-allowed"}
                        title={canEdit ? "Edit" : `DENIED — ${user.role} lacks EDIT on COURSES`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost"
                        disabled={!canDelete}
                        onClick={() => canDelete && remove(c)}
                        className={canDelete ? "text-red-400 hover:text-red-300 hover:bg-red-500/10" : "text-muted-foreground/40 cursor-not-allowed"}
                        title={canDelete ? "Delete" : `DENIED — ${user.role} lacks DELETE on COURSES`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="bg-card border-border/70">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {editing ? <Pencil className="h-4 w-4 text-amber-400" /> : <Plus className="h-4 w-4 text-emerald-400" />}
              {editing ? "Edit course record" : "Add course record"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              The server will re-check your role&apos;s permissions before saving.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-mono uppercase text-muted-foreground">Code</Label>
              <Input value={form.code ?? ""} onChange={(e) => setForm({ ...form, code: e.target.value })} className="font-mono bg-input/60" required />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-mono uppercase text-muted-foreground">Title</Label>
              <Input value={form.title ?? ""} onChange={(e) => setForm({ ...form, title: e.target.value })} className="bg-input/60" required />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono uppercase text-muted-foreground">Instructor</Label>
                <Input value={form.instructor ?? ""} onChange={(e) => setForm({ ...form, instructor: e.target.value })} className="bg-input/60" required />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono uppercase text-muted-foreground">Credits</Label>
                <Input type="number" min={1} max={8} value={form.credits ?? 3} onChange={(e) => setForm({ ...form, credits: Number(e.target.value) })} className="font-mono-num bg-input/60" required />
              </div>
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
