import { useMemo, useState } from "react";
import { ArrowRight, GraduationCap, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { studentsApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";

export type PlacementAction = "promote" | "retain";

interface Year {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
}
interface ClassDef {
  id: string;
  name: string;
  ordinal: number;
  level?: string | null;
  parent_id?: string | null;
  stream_name?: string | null;
  is_archived?: boolean;
}
export interface PlacementEnrollment {
  id: string;
  classroom_definition: { id: string; name: string };
  academic_year: { id: string; name: string; start_date: string };
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Promote (next class, later year) or retain (same class, later year) one student.
 * Defaults: the next academic year, and the next class by the school's class order within the
 * same level. When that class has streams, the admin picks one (same stream name pre-picked).
 * At the end of a level (Senior 4, Senior 6) there's no next class: the student completes instead.
 */
export function PlacementDialog({
  action,
  schoolId,
  student,
  enrollment,
  years,
  classes,
  onClose,
  onDone,
}: {
  action: PlacementAction;
  schoolId: string;
  student: { id: string; first_name: string; last_name: string };
  enrollment: PlacementEnrollment;
  years: Year[];
  classes: ClassDef[];
  onClose: () => void;
  onDone: () => void | Promise<void>;
}) {
  const promote = action === "promote";
  const current = enrollment.classroom_definition;

  // Only later academic years can receive the student
  const laterYears = useMemo(
    () =>
      years
        .filter((y) => new Date(y.start_date) > new Date(enrollment.academic_year.start_date))
        .sort((a, b) => +new Date(a.start_date) - +new Date(b.start_date)),
    [years, enrollment],
  );
  const mine = classes.find((c) => c.id === current.id);
  // Classes students can be in (streams stand in for their class) after this one, same level only;
  // streams share their class's order, so the lowest later order gives the class or all its streams
  const targets = useMemo(() => {
    if (!promote) return [current as ClassDef];
    if (!mine) return [];
    const later = classes.filter((c) => !c.is_archived && c.ordinal > mine.ordinal && (c.level ?? null) === (mine.level ?? null));
    if (!later.length) return [];
    const nextOrdinal = Math.min(...later.map((c) => c.ordinal));
    return later.filter((c) => c.ordinal === nextOrdinal).sort((a, b) => a.name.localeCompare(b.name));
  }, [promote, classes, current, mine]);
  const [targetId, setTargetId] = useState(
    () => (targets.find((t) => mine?.stream_name && t.stream_name === mine.stream_name) ?? (targets.length === 1 ? targets[0] : null))?.id ?? "",
  );
  const target = targets.find((t) => t.id === targetId) ?? null;
  const hasStreams = targets.length > 1;
  // Last class of its level: nothing to promote to, so the student completes
  const completes = promote && !!mine && targets.length === 0;

  const [yearId, setYearId] = useState(laterYears[0]?.id ?? "");
  const year = laterYears.find((y) => y.id === yearId);
  // Placement date: the start of the new year, or today if that year has already started
  const defaultDate = (y?: Year) => (y ? ymd(new Date(Math.max(+new Date(y.start_date), Math.min(Date.now(), +new Date(y.end_date))))) : "");
  const [date, setDate] = useState(defaultDate(laterYears[0]));
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completeDate, setCompleteDate] = useState(ymd(new Date()));

  const blocker = completes
    ? null
    : !laterYears.length
      ? `There's no academic year after ${enrollment.academic_year.name} yet. Add next year in Academic Structure first.`
      : !targets.length
        ? `${current.name} isn't in the class list any more, so there is no class to promote to.`
        : null;

  const submit = async () => {
    setError(null);
    setSaving(true);
    try {
      const res = completes
        ? await studentsApi.complete(schoolId, student.id, {
            fromEnrollmentId: enrollment.id,
            actionDate: new Date(`${completeDate}T00:00:00Z`).toISOString(),
          })
        : await studentsApi.place(action, schoolId, student.id, {
            fromEnrollmentId: enrollment.id,
            toYearId: year!.id,
            toDefinitionId: target!.id,
            actionDate: new Date(`${date}T00:00:00Z`).toISOString(),
            ...(note.trim() ? { narration: note.trim() } : {}),
          });
      if (!res.ok) {
        setError(await errorMessage(res, "Please try again."));
        return;
      }
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
      return;
    } finally {
      setSaving(false);
    }
    await onDone();
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{completes ? "Complete level" : promote ? "Promote student" : "Retain student"}</DialogTitle>
          <DialogDescription>
            {completes
              ? `${current.name} is the last class${mine?.level ? ` of ${mine.level}` : ""}, so there's no class to promote to.`
              : promote
                ? `Move ${student.first_name} ${student.last_name} up to the next class for a new academic year.`
                : `${student.first_name} ${student.last_name} repeats ${current.name} in a new academic year.`}
          </DialogDescription>
        </DialogHeader>

        {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {completes ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-lg bg-indigo-50 p-4 text-sm text-indigo-900">
              <GraduationCap className="h-5 w-5 shrink-0" />
              <p>
                Mark {student.first_name} as having completed {mine?.level ?? current.name}. They leave {current.name} and
                aren't in a class after this{mine?.level ? `; if they continue (e.g. into A-Level), enroll them from the To enroll tab` : ""}.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-cdate">Completed on</Label>
              <Input id="p-cdate" type="date" value={completeDate} onChange={(e) => setCompleteDate(e.target.value)} />
            </div>
          </div>
        ) : blocker ? (
          <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">{blocker}</p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-center gap-3 rounded-lg bg-slate-50 p-4 text-sm">
              <div className="text-center">
                <div className="font-semibold text-slate-900">{current.name}</div>
                <div className="text-slate-500">{enrollment.academic_year.name}</div>
              </div>
              {promote ? <ArrowRight className="h-5 w-5 text-slate-400" /> : <Repeat className="h-5 w-5 text-slate-400" />}
              <div className="text-center">
                <div className="font-semibold text-emerald-700">{target?.name ?? "Choose a stream"}</div>
                <div className="text-slate-500">{year?.name ?? "—"}</div>
              </div>
            </div>

            {hasStreams && (
              <div className="space-y-1.5">
                <Label htmlFor="p-stream">Stream</Label>
                <Select value={targetId} onValueChange={setTargetId}>
                  <SelectTrigger id="p-stream">
                    <SelectValue placeholder="Choose a stream" />
                  </SelectTrigger>
                  <SelectContent>
                    {targets.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="p-year">New academic year</Label>
              <Select
                value={yearId}
                onValueChange={(v) => {
                  setYearId(v);
                  setDate(defaultDate(laterYears.find((y) => y.id === v)));
                }}
              >
                <SelectTrigger id="p-year">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {laterYears.map((y) => (
                    <SelectItem key={y.id} value={y.id}>
                      {y.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-date">Starts on</Label>
              <Input
                id="p-date"
                type="date"
                value={date}
                min={year ? ymd(new Date(year.start_date)) : undefined}
                max={year ? ymd(new Date(year.end_date)) : undefined}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-note">
                Note <span className="font-normal text-slate-400">(optional)</span>
              </Label>
              <Input id="p-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={promote ? "" : "e.g. reason for repeating"} />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {blocker ? "Close" : "Cancel"}
          </Button>
          {completes ? (
            <Button onClick={submit} disabled={saving || !completeDate}>
              {saving ? "Saving…" : `Mark as completed`}
            </Button>
          ) : (
            !blocker && (
              <Button onClick={submit} disabled={saving || !date || !target || !year}>
                {saving ? "Saving…" : !target ? "Choose a stream" : promote ? `Promote to ${target.name}` : `Retain in ${target.name}`}
              </Button>
            )
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
