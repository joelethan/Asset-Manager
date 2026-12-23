import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Select from "react-select";
import { AlertTriangle, CheckCircle2, MailX, UserX, Users, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select as ShadSelect, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useGuardianCoverage, type CoverageGroup, type CoverageRow } from "@/hooks/use-guardians";
import { guardiansApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { RELATIONS } from "@/lib/guardians";

export type StudentOption = { value: string; label: string };

// ---- Inline notices (the app doesn't use toasts) ----

export interface Notice {
  tone: "success" | "error";
  text: string;
}

/** A dismissible line of feedback shown in place, next to what the person just did. */
export function InlineNotice({ notice, onDismiss }: { notice: Notice | null; onDismiss: () => void }) {
  if (!notice) return null;
  const ok = notice.tone === "success";
  return (
    <div
      role={ok ? "status" : "alert"}
      className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm ${ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}
    >
      {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
      <span className="mr-auto">{notice.text}</span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="opacity-60 hover:opacity-100">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

// ---- Add a guardian ----

interface AddProps {
  open: boolean;
  onClose: () => void;
  studentOptions: StudentOption[];
  studentsLoading?: boolean;
  /** Opened for one student (from "Students with no guardian"): picked, and made primary */
  presetStudentId?: string;
  /** Told when the guardian is added, to show it on the page */
  onAdded?: (text: string) => void;
}

const emptyForm = { studentId: "", firstName: "", lastName: "", email: "", phone: "", relation: "Mother", primary: true };

/** Add a guardian for a student, without leaving the Guardians page. */
export function AddGuardianDialog({ open, onClose, studentOptions, studentsLoading, presetStudentId, onAdded }: AddProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({ ...emptyForm, studentId: presetStudentId ?? "" });
      setError(null);
    }
  }, [open, presetStudentId]);

  const set = <K extends keyof typeof emptyForm>(k: K, v: (typeof emptyForm)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const student = studentOptions.find((o) => o.value === form.studentId) ?? null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.studentId) return setError("Choose the student this guardian belongs to.");
    if (!form.firstName.trim() || !form.lastName.trim()) return setError("Enter the guardian's first and last name.");
    setSaving(true);
    setError(null);
    try {
      const res = await guardiansApi.create({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        students: [{ id: form.studentId, relation: form.relation, is_primary: form.primary }],
      });
      if (!res.ok) {
        setError(await errorMessage(res, "Couldn't add the guardian. Please try again."));
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["guardians"] });
      onAdded?.(`Added ${form.firstName.trim()} ${form.lastName.trim()}${student ? ` as guardian of ${student.label}` : ""}.`);
      onClose();
    } catch {
      setError("Couldn't reach Atom. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogTitle>Add guardian</DialogTitle>
        <DialogDescription>The parent or guardian the school contacts about this student.</DialogDescription>
        <form onSubmit={submit} className="mt-2 space-y-4">
          <div>
            <Label htmlFor="addGuardianStudent">Student *</Label>
            <Select
              inputId="addGuardianStudent"
              options={studentOptions}
              value={student}
              onChange={(o: StudentOption | null) => set("studentId", o?.value ?? "")}
              placeholder="Search for a student..."
              isDisabled={studentsLoading || !!presetStudentId}
              isLoading={studentsLoading}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="addFirstName">First name *</Label>
              <Input id="addFirstName" value={form.firstName} onChange={(e) => set("firstName", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="addLastName">Last name *</Label>
              <Input id="addLastName" value={form.lastName} onChange={(e) => set("lastName", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="addEmail">Email</Label>
              <Input id="addEmail" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="addPhone">Phone</Label>
              <Input id="addPhone" placeholder="0701234567" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="addRelation">Relation</Label>
              <ShadSelect value={form.relation} onValueChange={(v) => set("relation", v)}>
                <SelectTrigger id="addRelation">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RELATIONS.map((r) => (
                    <SelectItem key={r} value={r}>{r}</SelectItem>
                  ))}
                </SelectContent>
              </ShadSelect>
            </div>
            <label className="flex items-start gap-2 pt-6 text-sm">
              <Checkbox checked={form.primary} onCheckedChange={(v) => set("primary", v === true)} className="mt-0.5" />
              <span>
                Primary guardian
                <span className="block text-xs text-slate-500">Messages to this student go to them. Replaces the current primary.</span>
              </span>
            </label>
          </div>
          <p className="text-xs text-slate-500">Add an email so messages reach them, and a mobile number for SMS.</p>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Adding…" : "Add guardian"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---- Who messages can't reach ----

type GroupKey = "noGuardian" | "noPrimary" | "primaryNoEmail";

const GROUPS: { key: GroupKey; title: string; hint: string; icon: typeof UserX }[] = [
  { key: "noGuardian", title: "No guardian", hint: "Students with no guardian at all.", icon: UserX },
  { key: "noPrimary", title: "No primary guardian", hint: "Messages to a student go to their primary guardian. Pick one.", icon: Users },
  { key: "primaryNoEmail", title: "Primary has no email", hint: "Their primary guardian has no email address, so email can't reach them.", icon: MailX },
];

interface CoverageProps {
  schoolId: string;
  classId?: string;
  classLabel?: string;
  canManage: boolean;
  onAddGuardian: (studentId: string) => void;
  onOpenStudent: (studentNo?: string) => void;
  /** Show this student's guardians in the list (to edit an email) */
  onFindStudent: (name: string) => void;
}

/** Counts of students no message can reach, each opening the list of those students and the fix. */
export function GuardianCoverageCard({ schoolId, classId, classLabel, canManage, onAddGuardian, onOpenStudent, onFindStudent }: CoverageProps) {
  const { data, isLoading, error } = useGuardianCoverage(schoolId, classId);
  const [open, setOpen] = useState<GroupKey | null>(null);

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{(error as Error).message}</AlertDescription>
      </Alert>
    );
  }
  if (isLoading || !data) return <Skeleton className="h-20 w-full" />;

  const problems = data.noGuardian.count + data.noPrimary.count + data.primaryNoEmail.count;
  const scope = classLabel ? `in ${classLabel}` : "at the school";
  if (data.totalStudents === 0) return null;
  if (problems === 0) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        <CheckCircle2 className="h-4 w-4" /> Every student {scope} has a primary guardian with an email address.
      </div>
    );
  }

  const group = open ? data[open] : null;
  const meta = GROUPS.find((g) => g.key === open);
  return (
    <div className="rounded-md border border-amber-200 bg-amber-50/60 p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-medium text-amber-900">
        <AlertTriangle className="h-4 w-4" />
        Messages can't reach every family {scope} ({data.totalStudents} students)
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {GROUPS.map(({ key, title, icon: Icon }) => {
          const count = data[key].count;
          return (
            <button
              key={key}
              type="button"
              disabled={count === 0}
              onClick={() => setOpen(key)}
              className="flex items-center gap-3 rounded-md border bg-white px-3 py-2 text-left transition hover:border-amber-300 disabled:cursor-default disabled:opacity-60 disabled:hover:border-slate-200"
            >
              <Icon className={`h-5 w-5 ${count ? "text-amber-600" : "text-slate-400"}`} />
              <span>
                <span className="block text-lg font-semibold leading-tight text-slate-900">{count}</span>
                <span className="text-xs text-slate-600">{title}</span>
              </span>
            </button>
          );
        })}
      </div>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-2xl">
          <DialogTitle>{meta?.title} ({group?.count ?? 0})</DialogTitle>
          <DialogDescription>{meta?.hint}</DialogDescription>
          {group && open && (
            <CoverageList
              group={group}
              kind={open}
              canManage={canManage}
              onAddGuardian={(id) => {
                setOpen(null);
                onAddGuardian(id);
              }}
              onOpenStudent={onOpenStudent}
              onFindStudent={(name) => {
                setOpen(null);
                onFindStudent(name);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CoverageList({
  group,
  kind,
  canManage,
  onAddGuardian,
  onOpenStudent,
  onFindStudent,
}: {
  group: CoverageGroup;
  kind: GroupKey;
  canManage: boolean;
  onAddGuardian: (studentId: string) => void;
  onOpenStudent: (studentNo?: string) => void;
  onFindStudent: (name: string) => void;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const makePrimary = async (row: CoverageRow, guardianId: string, name: string) => {
    setBusy(`${row.id}-${guardianId}`);
    setNotice(null);
    try {
      const res = await guardiansApi.setPrimary(row.id, guardianId);
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't set the primary guardian."));
      setNotice({ tone: "success", text: `${name} is now ${row.name}'s primary guardian.` });
      await queryClient.invalidateQueries({ queryKey: ["guardians"] });
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message || "Couldn't set the primary guardian." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="max-h-[60vh] space-y-2 overflow-y-auto">
      <InlineNotice notice={notice} onDismiss={() => setNotice(null)} />
      <ul className="divide-y">
        {group.students.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
            <div className="mr-auto min-w-[10rem]">
              <button type="button" className="text-left font-medium text-primary hover:underline" onClick={() => onOpenStudent(row.student_no ?? undefined)}>
                {row.name}
              </button>
              <div className="text-xs text-slate-500">{[row.className, row.student_no].filter(Boolean).join(" · ")}</div>
            </div>
            {canManage && kind === "noGuardian" && (
              <Button size="sm" variant="outline" onClick={() => onAddGuardian(row.id)}>Add guardian</Button>
            )}
            {canManage &&
              kind === "noPrimary" &&
              row.guardians.map((g) => (
                <Button
                  key={g.id}
                  size="sm"
                  variant="outline"
                  disabled={busy === `${row.id}-${g.id}`}
                  onClick={() => makePrimary(row, g.id, g.name)}
                  title={`Make ${g.name} the primary guardian`}
                >
                  {busy === `${row.id}-${g.id}` ? "Setting…" : `Make ${g.name} primary`}
                </Button>
              ))}
            {canManage && kind === "primaryNoEmail" && (
              <Button size="sm" variant="outline" onClick={() => onFindStudent(row.name)}>Show guardians</Button>
            )}
          </li>
        ))}
      </ul>
      {group.count > group.students.length && (
        <p className="mt-3 text-xs text-slate-500">
          Showing the first {group.students.length} of {group.count}. Pick a class above to see the rest class by class.
        </p>
      )}
    </div>
  );
}
