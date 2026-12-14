import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { AlertCircle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { enrollmentsApi, promotionsApi, type PromotionOverview } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { currentYearOf, type DirectoryStudent } from "./shared";

interface Year {
  id: string;
  name: string;
  status?: string;
  start_date: string;
  end_date: string;
  terms?: Array<{ id: string; name: string; start_date: string; end_date: string }>;
}
interface ClassDef {
  id: string;
  name: string;
  ordinal: number;
  is_archived?: boolean;
}

/** The class last used for enrolling at this school, offered first next time */
const lastClassKey = (schoolId: string) => `atom:last-enroll-class:${schoolId}`;
const readLastClass = (schoolId: string) => {
  try {
    return localStorage.getItem(lastClassKey(schoolId)) ?? "";
  } catch {
    return "";
  }
};

const ymd = (d: string | Date) => new Date(d).toISOString().slice(0, 10);
/**
 * The day enrolment starts. During the year: the start of the current term (or, in a holiday,
 * the next one), so the student counts in that term's marks, report cards and fees. Otherwise
 * the year's first day.
 */
const startFor = (y?: Year) => {
  if (!y) return "";
  const now = Date.now();
  if (+new Date(y.start_date) <= now && now <= +new Date(y.end_date)) {
    const term = y.terms?.find((t) => now <= +new Date(t.end_date));
    return term ? ymd(term.start_date) : ymd(new Date());
  }
  return ymd(y.start_date);
};

export interface EnrollResult {
  count: number;
  yearId: string;
  yearName: string;
  classId: string;
  className: string;
}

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
  /** After a successful enroll: where the students went (to offer "View class") */
  onDone: (result: EnrollResult) => void | Promise<void>;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const sortedYears = useMemo(() => [...years].sort((a, b) => +new Date(b.start_date) - +new Date(a.start_date)), [years]);
  const sortedClasses = useMemo(() => classes.filter((c) => !c.is_archived).sort((a, b) => a.ordinal - b.ordinal), [classes]);
  const initialYear = currentYearOf(years);
  const [yearId, setYearId] = useState(initialYear?.id ?? "");
  // Start on the class used last time, if it still exists
  const [classId, setClassId] = useState(() => {
    const last = readLastClass(schoolId);
    return classes.some((c) => c.id === last && !c.is_archived) ? last : "";
  });
  const [date, setDate] = useState(startFor(initialYear));
  const [saving, setSaving] = useState(false);
  /** Why the last attempt failed, shown in the dialog (e.g. a student is already enrolled this year) */
  const [error, setError] = useState<string | null>(null);
  const year = years.find((y) => y.id === yearId);

  // How many students are already in each class this year (shown in the class list)
  const { data: overview } = useQuery({
    queryKey: ["promotion-overview", yearId],
    enabled: !!yearId,
    staleTime: 60_000,
    queryFn: async (): Promise<PromotionOverview> => {
      const res = await promotionsApi.overview(yearId);
      if (!res.ok) throw new Error("Couldn't load class sizes");
      return res.json();
    },
  });
  const inClass = (id: string) => overview?.classes.find((c) => c.id === id)?.remaining;

  const dateProblem =
    !date ? "Choose a start date" : year && (date < ymd(year.start_date) || date > ymd(year.end_date)) ? `Choose a date within ${year.name}` : null;

  const enroll = async () => {
    setSaving(true);
    setError(null);
    let res: Response;
    try {
      res = await enrollmentsApi.bulkCreate(yearId, classId, schoolId, {
        enrollments: students.map((s) => ({ studentId: s.id, startDate: new Date(`${date}T00:00:00Z`).toISOString() })),
      });
    } catch {
      setSaving(false);
      setError("Couldn't reach Atom. Check your connection and try again.");
      return;
    }
    if (!res.ok) {
      // e.g. "Students already have active enrollments in this academic year: …"
      setError(await errorMessage(res, "Couldn't enroll the students. Please try again."));
      setSaving(false);
      return;
    }
    setSaving(false);
    try {
      localStorage.setItem(lastClassKey(schoolId), classId);
    } catch {
      /* private mode: just don't remember */
    }
    // Class sizes and class lists elsewhere now include these students
    queryClient.invalidateQueries({ queryKey: ["promotion-overview"] });
    queryClient.invalidateQueries({ queryKey: ["enrolled-class", schoolId] });
    const className = sortedClasses.find((c) => c.id === classId)?.name ?? "the class";
    toast({ title: `${students.length} student${students.length === 1 ? "" : "s"} enrolled in ${className} (${year?.name})` });
    await onDone({ count: students.length, yearId, yearName: year?.name ?? "", classId, className });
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
              <Select value={yearId} onValueChange={(v) => { setYearId(v); setDate(startFor(years.find((y) => y.id === v))); setError(null); }}>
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
              <Select value={classId} onValueChange={(v) => { setClassId(v); setError(null); }}>
                <SelectTrigger id="be-class"><SelectValue placeholder="Choose…" /></SelectTrigger>
                <SelectContent>
                  {sortedClasses.map((c) => {
                    const n = inClass(c.id);
                    return (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                        {n !== undefined && <span className="ml-2 text-slate-400">· {n} student{n === 1 ? "" : "s"}</span>}
                      </SelectItem>
                    );
                  })}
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
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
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
