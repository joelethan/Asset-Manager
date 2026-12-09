import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { enrollmentsApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { currentYearOf, type DirectoryStudent } from "./shared";

interface Year {
  id: string;
  name: string;
  status?: string;
  start_date: string;
  end_date: string;
}
interface ClassDef {
  id: string;
  name: string;
  ordinal: number;
  is_archived?: boolean;
}

const ymd = (d: string | Date) => new Date(d).toISOString().slice(0, 10);
/** The day enrolment starts: today if it's within the year, else the year's first day */
const startFor = (y?: Year) => {
  if (!y) return "";
  const now = Date.now();
  return +new Date(y.start_date) <= now && now <= +new Date(y.end_date) ? ymd(new Date()) : ymd(y.start_date);
};

/** Put the selected students into one class for an academic year. */
export function BulkEnrollDialog({
  schoolId,
  students,
  years,
  classes,
  onClose,
  onDone,
}: {
  schoolId: string;
  students: DirectoryStudent[];
  years: Year[];
  classes: ClassDef[];
  onClose: () => void;
  onDone: () => void | Promise<void>;
}) {
  const { toast } = useToast();
  const sortedYears = useMemo(() => [...years].sort((a, b) => +new Date(b.start_date) - +new Date(a.start_date)), [years]);
  const sortedClasses = useMemo(() => classes.filter((c) => !c.is_archived).sort((a, b) => a.ordinal - b.ordinal), [classes]);
  const initialYear = currentYearOf(years);
  const [yearId, setYearId] = useState(initialYear?.id ?? "");
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState(startFor(initialYear));
  const [saving, setSaving] = useState(false);
  const year = years.find((y) => y.id === yearId);
  const dateProblem =
    !date ? "Choose a start date" : year && (date < ymd(year.start_date) || date > ymd(year.end_date)) ? `Choose a date within ${year.name}` : null;

  const enroll = async () => {
    setSaving(true);
    const res = await enrollmentsApi.bulkCreate(yearId, classId, schoolId, {
      enrollments: students.map((s) => ({ studentId: s.id, startDate: new Date(`${date}T00:00:00Z`).toISOString() })),
    });
    setSaving(false);
    if (!res.ok) {
      // e.g. "Students already have active enrollments in this academic year: …"
      toast({ title: "Couldn't enroll the students", description: await errorMessage(res, "Please try again."), variant: "destructive" });
      return;
    }
    const className = sortedClasses.find((c) => c.id === classId)?.name;
    toast({ title: `${students.length} student${students.length === 1 ? "" : "s"} enrolled in ${className} (${year?.name})` });
    await onDone();
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Enroll {students.length} student{students.length === 1 ? "" : "s"}</DialogTitle>
          <DialogDescription>Choose the class and academic year they join.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="be-year">Academic year</Label>
              <Select value={yearId} onValueChange={(v) => { setYearId(v); setDate(startFor(years.find((y) => y.id === v))); }}>
                <SelectTrigger id="be-year"><SelectValue placeholder="Choose…" /></SelectTrigger>
                <SelectContent>
                  {sortedYears.map((y) => (
                    <SelectItem key={y.id} value={y.id}>
                      {y.name}
                      {y.status === "active" && <span className="ml-2 font-semibold text-green-600">(Active)</span>}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="be-class">Class</Label>
              <Select value={classId} onValueChange={setClassId}>
                <SelectTrigger id="be-class"><SelectValue placeholder="Choose…" /></SelectTrigger>
                <SelectContent>
                  {sortedClasses.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="be-date">Starts on</Label>
            <Input
              id="be-date"
              type="date"
              value={date}
              min={year ? ymd(year.start_date) : undefined}
              max={year ? ymd(year.end_date) : undefined}
              onChange={(e) => setDate(e.target.value)}
            />
            {dateProblem && date ? <p className="text-xs text-red-600">{dateProblem}</p> : null}
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium text-slate-700">Students</p>
            <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              {students.map((s) => (
                <li key={s.id}>
                  <span className="font-medium text-slate-900">{s.first_name} {s.last_name}</span>
                  <span className="text-slate-500"> · {s.student_no}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={enroll} disabled={saving || !yearId || !classId || !!dateProblem}>
            {saving ? "Enrolling…" : "Enroll"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
