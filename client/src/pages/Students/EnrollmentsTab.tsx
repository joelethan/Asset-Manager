import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Loader2, RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OptimizedImage } from "@/components/common/OptimizedImage";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useStructure, useStructureLoading } from "@/context/StructureContext";
import { useSessionState } from "@/hooks/use-session-state";
import { enrollmentsApi, type EnrolledClass } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { currentYearOf, EmptyState, fmtDay, OutcomeBadge } from "./shared";

/**
 * Who's in a class: loads as soon as a year and class are chosen (current year pre-selected).
 * The current year shows who is in the class now; a past year shows who was in it that year,
 * with what happened to each.
 */
export function EnrollmentsTab({
  schoolId,
  canManage,
  focus,
  onEnrollStudents,
}: {
  schoolId: string;
  canManage: boolean;
  /** Open on this year and class (e.g. "View class" right after enrolling) */
  focus?: { yearId: string; classId: string; at: number } | null;
  /** Open the To enroll tab */
  onEnrollStudents?: () => void;
}) {
  const { structure } = useStructure();
  const structureLoading = useStructureLoading(schoolId);
  const years = useMemo(() => [...((structure?.years ?? []) as any[])].sort((a, b) => +new Date(b.start_date) - +new Date(a.start_date)), [structure]);
  const classes = useMemo(
    () => [...((structure?.definitionsOptions ?? []) as any[])].filter((c) => !c.is_archived).sort((a, b) => a.ordinal - b.ordinal),
    [structure],
  );
  const current = currentYearOf(years);

  // Remembered for this browser tab, so leaving the page and coming back lands on the same class
  const [yearId, setYearId] = useSessionState(`atom:enrollments:year:${schoolId}`, "");
  const [classId, setClassId] = useSessionState(`atom:enrollments:class:${schoolId}`, "");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [showLeavers, setShowLeavers] = useState(false);
  useEffect(() => {
    if (current && !years.some((y) => y.id === yearId)) setYearId(current.id);
  }, [current, years, yearId, setYearId]);
  // A remembered class that has since been deleted: clear it
  useEffect(() => {
    if (classId && classes.length && !classes.some((c) => c.id === classId)) setClassId("");
  }, [classId, classes, setClassId]);
  useEffect(() => {
    if (!focus) return;
    setYearId(focus.yearId);
    setClassId(focus.classId);
    setShowLeavers(false);
  }, [focus]);

  const { data, isFetching, isPlaceholderData, error, refetch } = useQuery({
    queryKey: ["enrolled-class", schoolId, yearId, classId],
    enabled: !!schoolId && !!yearId && !!classId,
    // Switching year or class keeps the current list on screen (dimmed) while the new one loads
    placeholderData: keepPreviousData,
    // Always ask the server again on switching, even for a class seen before (the app default keeps data forever)
    staleTime: 0,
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
  const filtered = isCurrent && !showLeavers ? all.filter((e) => !e.outcome || e.outcome.status === "active") : all;
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  // Back to page 1 when the list changes; never past the last page
  useEffect(() => setPage(1), [yearId, classId, showLeavers, perPage]);
  const currentPage = Math.min(page, totalPages);
  const shown = filtered.slice((currentPage - 1) * perPage, currentPage * perPage);

  return (
    <Card className="border-slate-200">
      <CardContent className="space-y-4 pt-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="en-year">Academic year</Label>
            <Select value={yearId} onValueChange={(v) => { setYearId(v); setShowLeavers(false); }}>
              <SelectTrigger loading={structureLoading} id="en-year"><SelectValue placeholder="Choose a year" /></SelectTrigger>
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
              <SelectTrigger loading={structureLoading} id="en-class"><SelectValue placeholder="Choose a class" /></SelectTrigger>
              <SelectContent>
                {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {!yearId || !classId ? (
          <EmptyState icon={<Users className="h-8 w-8 text-slate-300" />} title="See who's in a class" text="Choose an academic year and a class." />
        ) : (isFetching && !data) || (isPlaceholderData && !all.length) ? (
          <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
        ) : error ? (
          <p className="rounded-md bg-red-50 p-4 text-sm text-red-700">{(error as Error).message}</p>
        ) : !all.length ? (
          <EmptyState
            icon={<Users className="h-8 w-8 text-slate-300" />}
            title={`No students in ${className} for ${year?.name ?? "this year"}`}
            text={canManage ? "Students who aren't in a class yet are on the To enroll tab." : "A School Admin can enroll students into this class."}
            action={canManage && onEnrollStudents ? <Button onClick={onEnrollStudents}>Enroll students</Button> : undefined}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-900">{isCurrent ? `In ${className} now` : `In ${className} during ${year?.name}`}</h3>
                <p className="text-sm text-slate-500">
                  {isPlaceholderData ? (
                    <span className="inline-flex items-center gap-1.5"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading {className}…</span>
                  ) : isCurrent
                    ? `${all.length - leavers.length} in the class${leavers.length ? ` · ${leavers.length} left this year` : ""}`
                    : `${all.length} attended · shows where each student went next`}
                </p>
              </div>
              <div className="flex items-center gap-3">
              <Button variant="ghost" size="sm" onClick={() => refetch()} disabled={isFetching} aria-busy={isFetching}>
                <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> {isFetching ? "Refreshing…" : "Refresh"}
              </Button>
              {isCurrent && leavers.length > 0 && (
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                  <input type="checkbox" className="h-4 w-4 rounded" checked={showLeavers} onChange={(e) => setShowLeavers(e.target.checked)} />
                  Show students who've left
                </label>
              )}
              </div>
            </div>
            <div className={`overflow-x-auto transition-opacity ${isPlaceholderData ? "pointer-events-none opacity-50" : ""}`} aria-busy={isPlaceholderData}>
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
            {filtered.length > 10 && (
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
                <div className="flex items-center gap-2">
                  <span>
                    {(currentPage - 1) * perPage + 1}–{Math.min(currentPage * perPage, filtered.length)} of {filtered.length}
                  </span>
                  <Select value={String(perPage)} onValueChange={(v) => setPerPage(Number(v))}>
                    <SelectTrigger className="h-8 w-[110px]"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {[10, 25, 50, 100].map((n) => <SelectItem key={n} value={String(n)}>{n} / page</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Prev</Button>
                  <span className="px-2">{currentPage} / {totalPages}</span>
                  <Button variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>Next</Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
