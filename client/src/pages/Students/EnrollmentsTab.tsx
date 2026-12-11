import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { OptimizedImage } from "@/components/common/OptimizedImage";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useStructure } from "@/context/StructureContext";
import { enrollmentsApi, type EnrolledClass } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { currentYearOf, EmptyState, fmtDay, OutcomeBadge } from "./shared";

/**
 * Who's in a class: loads as soon as a year and class are chosen (current year pre-selected).
 * The current year shows who is in the class now; a past year shows who was in it that year,
 * with what happened to each.
 */
export function EnrollmentsTab({ schoolId, canManage }: { schoolId: string; canManage: boolean }) {
  const { structure } = useStructure();
  const years = useMemo(() => [...((structure?.years ?? []) as any[])].sort((a, b) => +new Date(b.start_date) - +new Date(a.start_date)), [structure]);
  const classes = useMemo(
    () => [...((structure?.definitionsOptions ?? []) as any[])].filter((c) => !c.is_archived).sort((a, b) => a.ordinal - b.ordinal),
    [structure],
  );
  const current = currentYearOf(years);

  const [yearId, setYearId] = useState("");
  const [classId, setClassId] = useState("");
  const [showLeavers, setShowLeavers] = useState(false);
  useEffect(() => {
    if (!yearId && current) setYearId(current.id);
  }, [current, yearId]);

  const { data, isFetching, error } = useQuery({
    queryKey: ["enrolled-class", schoolId, yearId, classId],
    enabled: !!schoolId && !!yearId && !!classId,
    queryFn: async (): Promise<EnrolledClass> => {
      const res = await enrollmentsApi.list(yearId, schoolId, classId);
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't load the class."));
      return res.json();
    },
  });

  const year = years.find((y) => y.id === yearId);
  const isCurrent = !!year && year.id === current?.id;
  const className = classes.find((c) => c.id === classId)?.name ?? "this class";
  const all = data?.students ?? [];
  const leavers = all.filter((e) => e.outcome && e.outcome.status !== "active");
  const shown = isCurrent && !showLeavers ? all.filter((e) => !e.outcome || e.outcome.status === "active") : all;

  return (
    <Card className="border-slate-200">
      <CardContent className="space-y-4 pt-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="en-year">Academic year</Label>
            <Select value={yearId} onValueChange={(v) => { setYearId(v); setShowLeavers(false); }}>
              <SelectTrigger id="en-year"><SelectValue placeholder="Choose a year" /></SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y.id} value={y.id}>
                    {y.name}
                    {y.status === "active" && <span className="ml-2 font-semibold text-green-600">(Active)</span>}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="en-class">Class</Label>
            <Select value={classId} onValueChange={(v) => { setClassId(v); setShowLeavers(false); }}>
              <SelectTrigger id="en-class"><SelectValue placeholder="Choose a class" /></SelectTrigger>
              <SelectContent>
                {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {!yearId || !classId ? (
          <EmptyState icon={<Users className="h-8 w-8 text-slate-300" />} title="See who's in a class" text="Choose an academic year and a class." />
        ) : isFetching && !data ? (
          <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
        ) : error ? (
          <p className="rounded-md bg-red-50 p-4 text-sm text-red-700">{(error as Error).message}</p>
        ) : !all.length ? (
          <EmptyState
            icon={<Users className="h-8 w-8 text-slate-300" />}
            title={`No students in ${className} for ${year?.name ?? "this year"}`}
            text={canManage ? "To enroll students, select them in the Student Directory and choose Enroll in a class." : "A School Admin can enroll students into this class."}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-900">{isCurrent ? `In ${className} now` : `In ${className} during ${year?.name}`}</h3>
                <p className="text-sm text-slate-500">
                  {isCurrent
                    ? `${all.length - leavers.length} in the class${leavers.length ? ` · ${leavers.length} left this year` : ""}`
                    : `${all.length} attended · shows where each student went next`}
                </p>
              </div>
              {isCurrent && leavers.length > 0 && (
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                  <input type="checkbox" className="h-4 w-4 rounded" checked={showLeavers} onChange={(e) => setShowLeavers(e.target.checked)} />
                  Show students who've left
                </label>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full table-auto border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="px-3 py-2 font-medium">Student</th>
                    <th className="px-3 py-2 font-medium">Student No</th>
                    <th className="px-3 py-2 font-medium">Reg No</th>
                    <th className="px-3 py-2 font-medium">{isCurrent ? "Status" : "Outcome"}</th>
                    <th className="px-3 py-2 font-medium">Enrolled</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((e) => (
                    <tr key={e.enrollmentId} className="border-t">
                      <td className="px-3 py-2 font-medium">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100">
                            {e.student.avatarUrl ? (
                              <OptimizedImage src={e.student.avatarUrl} width={32} faces alt="" className="h-full w-full object-cover" />
                            ) : (
                              <span className="text-xs font-bold text-slate-400">{e.student.firstName?.charAt(0)}{e.student.lastName?.charAt(0)}</span>
                            )}
                          </div>
                          <span>{e.student.firstName} {e.student.lastName}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2">{e.student.studentNo || "—"}</td>
                      <td className="px-3 py-2">{e.student.regNo || "—"}</td>
                      <td className="px-3 py-2"><OutcomeBadge outcome={e.outcome} /></td>
                      <td className="px-3 py-2">{fmtDay(e.startDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
