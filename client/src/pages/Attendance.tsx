import { useEffect, useMemo, useState } from "react";
import { RefreshButton } from "@/components/common/RefreshButton";
import { AlertCircle, BarChart3, CheckCheck, ClipboardCheck, Download, Loader2, Save, type LucideIcon } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import NoDataComponent from "@/components/common/NoDataComponent";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAttendanceEnabled, useTenant } from "@/context/TenantContext";
import { useStructure, useStructureLoading } from "@/context/StructureContext";
import { useToast } from "@/hooks/use-toast";
import { useUrlTab } from "@/hooks/use-url-tab";
import { useDefaultYearTerm, useSchoolYears } from "@/hooks/use-school-years";
import { useAttendanceSummary, useRegister, useSaveRegister, type SummaryRow } from "@/hooks/use-attendance";
import type { AttendanceStatus } from "@/lib/api";
import { groupForPicking } from "@/lib/streams";

const STATUSES: { value: AttendanceStatus; label: string; short: string; on: string }[] = [
  { value: "PRESENT", label: "Present", short: "P", on: "bg-green-600 text-white border-green-600" },
  { value: "LATE", label: "Late", short: "L", on: "bg-amber-500 text-white border-amber-500" },
  { value: "ABSENT", label: "Absent", short: "A", on: "bg-red-600 text-white border-red-600" },
  { value: "EXCUSED", label: "Excused", short: "E", on: "bg-slate-600 text-white border-slate-600" },
];

/** Today on this device, as YYYY-MM-DD */
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** Attendance, or a notice when the school has it switched off (nothing is fetched then). */
export default function Attendance() {
  if (!useAttendanceEnabled()) {
    return (
      <AppLayout title="Attendance" breadcrumbs={[{ label: "Attendance" }]}>
        <div className="rounded-md border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Attendance is switched off for this school. A School Admin can turn it on in School profile.
        </div>
      </AppLayout>
    );
  }
  return <AttendanceInner />;
}

function AttendanceInner() {
  const [tab, setTab] = useUrlTab(["register", "reports"], "register");
  return (
    <AppLayout title="Attendance" description="Take each class's daily register and see who is missing school." breadcrumbs={[{ label: "Attendance" }]}>
      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList>
          <TabsTrigger value="register">Take register</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
        </TabsList>
        <TabsContent value="register" className="mt-6">
          <TakeRegister />
        </TabsContent>
        <TabsContent value="reports" className="mt-6">
          <Reports />
        </TabsContent>
      </Tabs>
    </AppLayout>
  );
}

/** Shown before a class is chosen */
function EmptyCard({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <Card className="border-dashed border-slate-300">
      <CardContent className="flex flex-col items-center px-6 py-14 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <Icon className="h-6 w-6 text-muted-foreground" />
        </div>
        <p className="mt-4 font-semibold">{title}</p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
      </CardContent>
    </Card>
  );
}

/** Loading placeholder shaped like a register: header, counts, then student rows with their buttons */
function RegisterSkeleton() {
  return (
    <Card aria-busy="true" aria-label="Loading the register" className="border-slate-200">
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-5 w-56" />
            <Skeleton className="h-4 w-40" />
          </div>
          <div className="flex gap-2">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-6 w-20 rounded-full" />)}
          </div>
        </div>
        <div className="divide-y rounded-lg border">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-2.5">
              <Skeleton className="h-3 w-4" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-20" />
              </div>
              <div className="flex gap-1">
                {Array.from({ length: 4 }).map((_, j) => <Skeleton key={j} className="h-9 w-9 rounded-md" />)}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/** Loading placeholder shaped like the report table */
function ReportSkeleton() {
  return (
    <div className="rounded-lg border" aria-busy="true" aria-label="Loading attendance">
      <div className="flex gap-4 bg-muted px-4 py-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-4 w-24" />
        <div className="ml-auto flex gap-6">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-4 w-12" />)}</div>
      </div>
      {Array.from({ length: 6 }).map((_, r) => (
        <div key={r} className="flex gap-4 border-t px-4 py-3">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-24" />
          <div className="ml-auto flex gap-6">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-4 w-12" />)}</div>
        </div>
      ))}
    </div>
  );
}

// ---- Take register ----------------------------------------------------------

function TakeRegister() {
  const { selectedTenant } = useTenant();
  const schoolId = selectedTenant?.id as string | undefined;
  const { structure, structureSchoolId, fetchStructure } = useStructure();
  const { toast } = useToast();

  useEffect(() => {
    if (schoolId && structureSchoolId !== schoolId) void fetchStructure(schoolId);
  }, [schoolId, structureSchoolId, fetchStructure]);

  // Streams take their own register, so the picker lists streams in place of their class
  const groups = useMemo(() => groupForPicking(((structure?.definitionsOptions ?? []) as any[]).filter((c) => !c.is_archived)), [structure]);
  const structureLoading = useStructureLoading(schoolId);
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState(localToday());
  const today = localToday();

  const registerQuery = useRegister(schoolId, classId, date);
  const register = registerQuery.data;
  const save = useSaveRegister(schoolId);

  // The marks being edited: saved marks, or everyone present on a new register
  const [marks, setMarks] = useState<Record<string, { status: AttendanceStatus; note: string }>>({});
  useEffect(() => {
    if (!register) return;
    setMarks(Object.fromEntries(register.students.map((s) => [s.studentId, { status: s.status ?? "PRESENT", note: s.note ?? "" }])));
  }, [register]);

  const counts = useMemo(() => {
    const c: Record<AttendanceStatus, number> = { PRESENT: 0, LATE: 0, ABSENT: 0, EXCUSED: 0 };
    Object.values(marks).forEach((m) => c[m.status]++);
    return c;
  }, [marks]);

  const dirty = useMemo(
    () => !!register && (!register.taken || register.students.some((s) => marks[s.studentId] && (marks[s.studentId].status !== s.status || (marks[s.studentId].note || null) !== s.note))),
    [register, marks],
  );

  const setMark = (id: string, patch: Partial<{ status: AttendanceStatus; note: string }>) =>
    setMarks((m) => ({ ...m, [id]: { ...m[id], ...patch } }));

  const onSave = () => {
    if (!register) return;
    save.mutate(
      {
        classId: register.classId,
        date: register.date,
        version: register.version,
        records: register.students.map((s) => ({ studentId: s.studentId, status: marks[s.studentId].status, note: marks[s.studentId].note.trim() || null })),
      },
      {
        onSuccess: () => toast({ title: `Register saved for ${register.className}` }),
        onError: (e) => toast({ variant: "destructive", title: "Couldn't save the register", description: (e as Error).message }),
      },
    );
  };

  const readOnly = !!register && !register.canEdit;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="space-y-2">
          <Label>Class</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger loading={structureLoading} className="w-64">
              <SelectValue placeholder="Choose a class" />
            </SelectTrigger>
            <SelectContent>
              {groups.map((g) =>
                g.isStreams ? (
                  <SelectGroup key={g.key}>
                    <SelectLabel>{g.label}</SelectLabel>
                    {g.items.map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectGroup>
                ) : (
                  <SelectItem key={g.key} value={g.key}>{g.label}</SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="register-date">Date</Label>
          <Input id="register-date" type="date" className="w-44" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
      </div>

      {!classId ? (
        <EmptyCard icon={ClipboardCheck} title="Choose a class" text="Pick a class (or stream) and a date above. Everyone starts as present: mark only who is late, absent or excused, then save." />
      ) : registerQuery.isLoading ? (
        <RegisterSkeleton />
      ) : registerQuery.error ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{(registerQuery.error as Error).message}</AlertDescription>
        </Alert>
      ) : register ? (
        <Card className="border-slate-200">
          <CardContent className="space-y-4 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold">
                  {register.className} · {new Date(`${register.date}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
                </p>
                <p className="text-sm text-muted-foreground">
                  {register.term.name}
                  {register.taken
                    ? ` · Taken by ${register.taken.by ?? "someone"}, ${when(register.taken.at)}${register.taken.updatedAt ? ` · Changed by ${register.taken.updatedBy ?? "someone"}, ${when(register.taken.updatedAt)}` : ""}`
                    : " · Not taken yet"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-sm">
                {STATUSES.map((s) => (
                  <span key={s.value} className="rounded-full border px-2.5 py-0.5">
                    {s.label}: <strong>{counts[s.value]}</strong>
                  </span>
                ))}
              </div>
            </div>

            {readOnly && (
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>Teachers can change a register for 7 days. Ask a school admin to change this one.</AlertDescription>
              </Alert>
            )}

            {register.students.length === 0 ? (
              <NoDataComponent message="No students were in this class on this date." />
            ) : (
              <>
                {!readOnly && (
                  <Button variant="outline" size="sm" onClick={() => setMarks((m) => Object.fromEntries(Object.entries(m).map(([id, v]) => [id, { ...v, status: "PRESENT" }])))}>
                    <CheckCheck className="mr-2 h-4 w-4" /> Mark everyone present
                  </Button>
                )}
                <div className="divide-y rounded-lg border">
                  {register.students.map((s, i) => {
                    const m = marks[s.studentId];
                    if (!m) return null;
                    return (
                      <div key={s.studentId} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                        <span className="w-6 text-right text-xs text-muted-foreground">{i + 1}</span>
                        <div className="min-w-[12rem] flex-1">
                          <p className="font-medium">{s.name}</p>
                          <p className="text-xs text-muted-foreground">{s.regNo}</p>
                        </div>
                        <div className="flex gap-1" role="radiogroup" aria-label={`Attendance for ${s.name}`}>
                          {STATUSES.map((st) => (
                            <button
                              key={st.value}
                              type="button"
                              role="radio"
                              aria-checked={m.status === st.value}
                              title={st.label}
                              disabled={readOnly}
                              onClick={() => setMark(s.studentId, { status: st.value })}
                              className={`h-9 w-9 rounded-md border text-sm font-semibold transition disabled:opacity-60 ${m.status === st.value ? st.on : "bg-background hover:bg-muted"}`}
                            >
                              {st.short}
                            </button>
                          ))}
                        </div>
                        {m.status !== "PRESENT" && (
                          <Input
                            className="h-9 w-full sm:w-56"
                            placeholder="Note (optional)"
                            value={m.note}
                            maxLength={300}
                            disabled={readOnly}
                            onChange={(e) => setMark(s.studentId, { note: e.target.value })}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
                {!readOnly && (
                  <div className="flex items-center justify-end gap-3">
                    {dirty && <span className="text-sm text-muted-foreground">Not saved yet</span>}
                    <Button onClick={onSave} disabled={save.isPending || !dirty}>
                      {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                      {register.taken ? "Save changes" : "Save register"}
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

// ---- Reports ----------------------------------------------------------

function Reports() {
  const { selectedTenant } = useTenant();
  const schoolId = selectedTenant?.id as string | undefined;
  const { structure } = useStructure();
  const schoolYears = useSchoolYears(schoolId);
  const [yearId, setYearId] = useState("");
  const [termId, setTermId] = useState("");
  const [classId, setClassId] = useState("");
  useDefaultYearTerm(schoolYears, yearId, (v) => { setYearId(v); setTermId(""); }, termId, setTermId);

  // Whole classes: a class with streams is reported as one, covering all its streams
  const classes = useMemo(
    () => groupForPicking(((structure?.definitionsOptions ?? []) as any[]).filter((c) => !c.is_archived)).map((g) => ({ id: g.key, name: g.label })),
    [structure],
  );
  const terms = schoolYears.termsFor(yearId);
  const summary = useAttendanceSummary(schoolId, yearId, classId, termId === "all" ? undefined : termId);
  const rows = summary.data?.students ?? [];

  const exportCsv = () => {
    const className = classes.find((c) => c.id === classId)?.name ?? "class";
    const termName = termId === "all" ? "whole year" : (terms.find((t: any) => t.id === termId)?.name ?? "");
    const head = ["Student", "Reg No", "Days marked", "Present", "Late", "Absent", "Excused", "Attendance %"];
    const body = rows.map((r) => [r.name, r.regNo, r.days, r.present, r.late, r.absent, r.excused, r.rate ?? ""]);
    const csv = [head, ...body].map((line) => line.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `Attendance ${className} ${termName}.csv`.trim();
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="space-y-2">
          <Label>Year</Label>
          <Select value={yearId} onValueChange={(v) => { setYearId(v); setTermId(""); }}>
            <SelectTrigger loading={schoolYears.isLoading} className="w-44"><SelectValue placeholder="Year" /></SelectTrigger>
            <SelectContent>
              {schoolYears.years.map((y: any) => <SelectItem key={y.id} value={y.id}>{y.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Term</Label>
          <Select value={termId} onValueChange={setTermId}>
            <SelectTrigger loading={schoolYears.isLoading} className="w-44"><SelectValue placeholder="Term" /></SelectTrigger>
            <SelectContent>
              {terms.map((t: any) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              <SelectItem value="all">Whole year</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Class</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger loading={schoolYears.isLoading} className="w-56"><SelectValue placeholder="Choose a class" /></SelectTrigger>
            <SelectContent>
              {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {classId && <RefreshButton onRefresh={() => summary.refetch()} refreshing={summary.isRefetching} />}
        {rows.length > 0 && (
          <Button variant="outline" onClick={exportCsv}>
            <Download className="mr-2 h-4 w-4" /> Export
          </Button>
        )}
      </div>

      {!classId ? (
        <EmptyCard icon={BarChart3} title="Choose a class" text="Pick a year, a term and a class above to see each student's attendance, lowest first." />
      ) : summary.isLoading ? (
        <ReportSkeleton />
      ) : summary.error ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{(summary.error as Error).message}</AlertDescription>
        </Alert>
      ) : rows.length === 0 ? (
        <Card><CardContent className="p-0"><NoDataComponent message="No registers have been taken for this class in this period. Take one under Take register." /></CardContent></Card>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {summary.data!.registersTaken} register{summary.data!.registersTaken === 1 ? "" : "s"} taken. Lowest attendance first; late counts as attended.
          </p>
          <div className="max-h-[65vh] overflow-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted">
                <tr className="text-left">
                  <th className="min-w-[12rem] px-4 py-3">Student</th>
                  <th className="min-w-[8rem] px-4 py-3">Reg No</th>
                  {["Days", "Present", "Late", "Absent", "Excused", "Attendance"].map((h) => (
                    <th key={h} className="px-4 py-3 text-right">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => <SummaryLine key={r.studentId} r={r} />)}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function SummaryLine({ r }: { r: SummaryRow }) {
  const low = r.rate !== null && r.rate < 80;
  return (
    <tr>
      <td className="px-4 py-3 font-medium">{r.name}</td>
      <td className="px-4 py-3 text-muted-foreground">{r.regNo}</td>
      <td className="px-4 py-3 text-right">{r.days}</td>
      <td className="px-4 py-3 text-right">{r.present}</td>
      <td className="px-4 py-3 text-right">{r.late}</td>
      <td className="px-4 py-3 text-right">{r.absent}</td>
      <td className="px-4 py-3 text-right">{r.excused}</td>
      <td className={`px-4 py-3 text-right font-semibold ${low ? "text-red-600" : ""}`}>{r.rate === null ? "—" : `${r.rate}%`}</td>
    </tr>
  );
}
