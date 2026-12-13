import React, { useState } from "react";
import { AlertCircle, BookOpen, ChevronDown, ChevronRight, Loader2, Pencil, RefreshCw, Search, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { subjectsApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { EditSubjectDialog } from "./EditSubjectDialog";
import { useSessionState } from "@/hooks/use-session-state";

interface SubjectRow {
  id: string;
  name: string;
  code?: string;
  description?: string | null;
  level?: string | null;
  components?: { id: string; name: string; code?: string; type: string }[];
}

/**
 * Every subject with its papers (click a row to see them). Searchable; the list reloads in the
 * background while what's cached stays on screen.
 */
export default function SubjectsListTab({
  schoolId,
  subjects,
  fetching,
  loadError,
  canManage,
  onRefresh,
  onCreate,
}: {
  schoolId: string;
  subjects: SubjectRow[];
  fetching: boolean;
  loadError: string | null;
  canManage: boolean;
  onRefresh: () => void | Promise<unknown>;
  onCreate: () => void;
}) {
  const [search, setSearch] = useState("");
  /** Show one level ("" = all); remembered for this browser tab */
  const [level, setLevel] = useSessionState(`atom:subjects:level:${schoolId}`, "");
  const levels = Array.from(new Set(subjects.map((s) => s.level).filter((l): l is string => !!l))).sort();
  const activeLevel = levels.includes(level) ? level : "";
  const [expanded, setExpanded] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SubjectRow | null>(null);
  const [editingSubject, setEditingSubject] = useState<SubjectRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const q = search.trim().toLowerCase();
  const inLevel = activeLevel ? subjects.filter((s) => s.level === activeLevel) : subjects;
  const shown = q
    ? inLevel.filter((s) =>
        [s.name, s.code, s.description, s.level, ...(s.components ?? []).map((c) => c.name)].some((v) => (v ?? "").toLowerCase().includes(q)),
      )
    : inLevel;

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const res = await subjectsApi.delete(schoolId, deleting.id);
      if (!res.ok) {
        setDeleteError(await errorMessage(res, "Couldn't delete the subject. Please try again."));
        return;
      }
      setDeleting(null);
      await onRefresh();
    } catch {
      setDeleteError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setDeleteBusy(false);
    }
  };

  // First load with nothing cached: placeholders
  if (fetching && subjects.length === 0) {
    return (
      <Card className="border-slate-200">
        <CardContent className="space-y-2 pt-6">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-slate-200">
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search subjects or papers" className="pl-8" />
        </div>
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <span>
            {shown.length !== subjects.length ? `${shown.length} of ${subjects.length}` : subjects.length} subject{subjects.length === 1 ? "" : "s"}
          </span>
          <Button variant="ghost" size="sm" className="text-slate-600" onClick={() => onRefresh()} disabled={fetching} aria-busy={fetching}>
            <RefreshCw className={`mr-1.5 h-4 w-4 ${fetching ? "animate-spin" : ""}`} />
            {fetching ? "Refreshing…" : "Refresh"}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {levels.length > 1 && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Show level">
            {["", ...levels].map((l) => (
              <Button key={l || "all"} size="sm" variant={activeLevel === l ? "default" : "outline"} onClick={() => setLevel(l)}>
                {l || "All levels"}
                <span className="ml-1.5 opacity-70">{l ? subjects.filter((s) => s.level === l).length : subjects.length}</span>
              </Button>
            ))}
          </div>
        )}
        {loadError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
              {loadError}
              <Button size="sm" variant="outline" onClick={() => onRefresh()}>Try again</Button>
            </AlertDescription>
          </Alert>
        )}
        {subjects.length === 0 ? (
          <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
            <BookOpen className="mb-3 h-10 w-10 text-slate-300" />
            <p className="font-medium text-slate-700">No subjects yet</p>
            <p className="mt-1 max-w-xs text-sm text-slate-500">Add the subjects your school teaches, with their papers.</p>
            {canManage && <Button className="mt-4" onClick={onCreate}>Create a subject</Button>}
          </div>
        ) : shown.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            No {activeLevel ? `${activeLevel} ` : ""}subjects{q ? ` match “${search}”` : ""}.
          </p>
        ) : (
          <div className="max-h-[55vh] overflow-auto rounded-md border">
            <table className="w-full table-auto border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-gray-100">
                <tr>
                  <th className="px-3 py-2 text-sm font-medium">Name</th>
                  <th className="hidden px-3 py-2 text-sm font-medium md:table-cell">Description</th>
                  <th className="px-3 py-2 text-sm font-medium">Level</th>
                  <th className="px-3 py-2 text-sm font-medium">Papers</th>
                  {canManage && <th className="px-3 py-2 text-right text-sm font-medium"><span className="sr-only">Actions</span></th>}
                </tr>
              </thead>
              <tbody>
                {shown.map((subject) => {
                  const open = expanded === subject.id;
                  const papers = subject.components ?? [];
                  return (
                    <React.Fragment key={subject.id}>
                      <tr
                        className={`cursor-pointer border-t hover:bg-slate-50 ${open ? "bg-blue-50/30" : ""}`}
                        onClick={() => setExpanded(open ? null : subject.id)}
                        aria-expanded={open}
                      >
                        <td className="px-3 py-2 font-medium">
                          <span className="inline-flex items-center gap-1.5">
                            {open ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
                            {subject.name}
                          </span>
                        </td>
                        <td className="hidden px-3 py-2 text-slate-600 md:table-cell">{subject.description || "—"}</td>
                        <td className="px-3 py-2 text-sm">{subject.level || "—"}</td>
                        <td className="px-3 py-2">
                          {papers.length ? (
                            <span className="text-xs text-blue-700">{papers.length} paper{papers.length === 1 ? "" : "s"}</span>
                          ) : (
                            <span className="text-xs text-gray-400">None</span>
                          )}
                        </td>
                        {canManage && (
                          <td className="whitespace-nowrap px-3 py-2 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Edit ${subject.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingSubject(subject);
                              }}
                              className="text-slate-600 hover:text-slate-900"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Delete ${subject.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteError(null);
                                setDeleting(subject);
                              }}
                              className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </td>
                        )}
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan={canManage ? 5 : 4} className="bg-blue-50/20 px-3 py-2">
                            {papers.length ? (
                              <div className="flex flex-wrap gap-2">
                                {papers.map((c) => (
                                  <div key={c.id} className="inline-flex min-w-[160px] flex-col items-start rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700">
                                    <div>
                                      {c.code && <span className="font-semibold">{c.code} · </span>}
                                      {c.name}
                                    </div>
                                    <div className="text-slate-600">Type: <span className="font-semibold">{c.type}</span></div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400">No papers for this subject.</span>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      {editingSubject && (
        <EditSubjectDialog schoolId={schoolId} subject={editingSubject} onClose={() => setEditingSubject(null)} onChanged={onRefresh} />
      )}

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && !deleteBusy && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the subject and its papers. A subject that already has assessments can't be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{deleteError}</AlertDescription>
            </Alert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteBusy}>Cancel</AlertDialogCancel>
            {/* A plain button, so the dialog stays open to show an error */}
            <Button variant="destructive" onClick={confirmDelete} disabled={deleteBusy}>
              {deleteBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete subject
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
