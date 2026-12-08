import { useMemo, useState } from "react";
import { ArrowRight, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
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
 * Defaults: the next academic year, and the next class by the school's class order.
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
  const { toast } = useToast();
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
  const target = useMemo(() => {
    if (!promote) return current;
    const mine = classes.find((c) => c.id === current.id);
    return mine
      ? classes.filter((c) => !c.is_archived && c.ordinal > mine.ordinal).sort((a, b) => a.ordinal - b.ordinal)[0] ?? null
      : null;
  }, [promote, classes, current]);

  const [yearId, setYearId] = useState(laterYears[0]?.id ?? "");
  const year = laterYears.find((y) => y.id === yearId);
  // Placement date: the start of the new year, or today if that year has already started
  const defaultDate = (y?: Year) => (y ? ymd(new Date(Math.max(+new Date(y.start_date), Math.min(Date.now(), +new Date(y.end_date))))) : "");
  const [date, setDate] = useState(defaultDate(laterYears[0]));
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const blocker = !laterYears.length
    ? `There's no academic year after ${enrollment.academic_year.name} yet. Add next year in Academic Structure first.`
    : !target
      ? `${current.name} is the last class, so there is no class to promote to.`
      : null;

  const submit = async () => {
    if (!target || !year) return;
    setSaving(true);
    const res = await studentsApi.place(action, schoolId, student.id, {
      fromEnrollmentId: enrollment.id,
      toYearId: year.id,
      toDefinitionId: target.id,
      actionDate: new Date(`${date}T00:00:00Z`).toISOString(),
      ...(note.trim() ? { narration: note.trim() } : {}),
    });
    setSaving(false);
    if (!res.ok) {
      toast({ title: promote ? "Couldn't promote the student" : "Couldn't retain the student", description: await errorMessage(res, "Please try again."), variant: "destructive" });
      return;
    }
    toast({ title: promote ? `${student.first_name} promoted to ${target.name} (${year.name})` : `${student.first_name} will repeat ${target.name} in ${year.name}` });
    await onDone();
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{promote ? "Promote student" : "Retain student"}</DialogTitle>
          <DialogDescription>
            {promote
              ? `Move ${student.first_name} ${student.last_name} up to the next class for a new academic year.`
              : `${student.first_name} ${student.last_name} repeats ${current.name} in a new academic year.`}
          </DialogDescription>
        </DialogHeader>

        {blocker ? (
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
                <div className="font-semibold text-emerald-700">{target!.name}</div>
                <div className="text-slate-500">{year?.name ?? "—"}</div>
              </div>
            </div>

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
          {!blocker && (
            <Button onClick={submit} disabled={saving || !date}>
              {saving ? "Saving…" : promote ? `Promote to ${target!.name}` : `Retain in ${target!.name}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
