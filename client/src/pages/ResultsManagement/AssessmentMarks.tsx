import { useEffect, useMemo } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useStructure } from "@/context/StructureContext";
import { useTenant } from "@/context/TenantContext";
import { useSessionState } from "@/hooks/use-session-state";
import { useDefaultYearTerm, useSchoolYears } from "@/hooks/use-school-years";
import { isActiveYear } from "@/lib/academic-years";
import { assessmentsApi, gradesApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { assessmentChoices, markChanges, type Draft, type MarkRow } from "@/lib/mark-sheet";
import { useTask } from "@/lib/pending-tasks";
import { groupForPicking } from "@/lib/streams";
import { getAssessmentTypeLabel } from "@/lib/utils";

interface SheetRow extends MarkRow {
  name: string;
  studentNo: string | null;
  regNo: string | null;
  percentage: number | null;
  letterGrade: string | null;
}
interface Sheet {
  assessment: { id: string; name: string; maxScore: number; subject: string; paper: string; stream: string | null };
  rows: SheetRow[];
}

const offline = "Couldn't reach the server. Check your connection and try again.";

/**
 * By Assessment: pick a class and an assessment and its mark sheet loads by itself. Every student
 * in the class is listed (all streams), and marks can be entered, corrected or cleared, then saved.
 */
export default function AssessmentMarks() {
  const { selectedTenant } = useTenant();
  const schoolId = selectedTenant?.id ?? "";
  const qc = useQueryClient();
  const { structure, fetchStructure, isLoading: structureLoading } = useStructure();

  const [sel, setSel] = useSessionState(`atom:results:marks:${schoolId}`, { yearId: "", termId: "", classKey: "", assessmentKey: "" });
  // Unsaved edits per assessment: kept when you leave the page and come back
  const [drafts, setDrafts] = useSessionState<Record<string, Record<string, Draft>>>(`atom:results:marks:drafts:${schoolId}`, {});
  const [notice, setNotice] = useSessionState<{ ok: boolean; text: string } | null>(`atom:results:marks:notice:${schoolId}`, null);
  const saveTask = useTask(`results:marks:save:${schoolId}`);

  const schoolYears = useSchoolYears(schoolId);
  useDefaultYearTerm(
    schoolYears,
    sel.yearId,
    (v) => setSel((p) => ({ ...p, yearId: v, termId: "", assessmentKey: "" })),
    sel.termId,
    (v) => setSel((p) => ({ ...p, termId: v, assessmentKey: "" })),
  );

  // Whole classes: a class split into streams is one choice covering all its streams
  const groups = useMemo(() => groupForPicking((structure?.definitionsOptions ?? []) as any[]), [structure]);
  const group = groups.find((g) => g.key === sel.classKey);
  const choices = useMemo(
    () => (group && sel.yearId && sel.termId ? assessmentChoices(group.items as any[], sel.yearId, sel.termId, getAssessmentTypeLabel) : []),
    [group, sel.yearId, sel.termId],
  );
  const choice = choices.find((c) => c.key === sel.assessmentKey);

  // A class or assessment that no longer exists (deleted, other year) is forgotten
  useEffect(() => {
    if (!structure || structureLoading) return;
    if (sel.classKey && !group) setSel((p) => ({ ...p, classKey: "", assessmentKey: "" }));
    else if (sel.assessmentKey && group && !choice) setSel((p) => ({ ...p, assessmentKey: "" }));
  }, [structure, structureLoading, group, choice, sel.classKey, sel.assessmentKey, setSel]);

  // Loads as soon as an assessment is picked: one sheet per stream's copy
  const sheetQueries = useQueries({
    queries: (choice?.copies ?? []).map((copy) => ({
      queryKey: ["mark-sheet", schoolId, copy.id],
      staleTime: 0,
      queryFn: async (): Promise<Sheet> => {
        const res = await assessmentsApi.markSheet(schoolId, copy.id);
        if (!res.ok) throw new Error(await errorMessage(res, "Couldn't load the marks. Please try again."));
        return res.json();
      },
    })),
  });
  const loading = sheetQueries.some((q) => q.isLoading);
  const loadError = sheetQueries.find((q) => q.error)?.error as Error | undefined;
  const sheets = sheetQueries.map((q) => q.data).filter(Boolean) as Sheet[];
  const multiStream = (choice?.copies.length ?? 0) > 1;
  const maxScore = sheets[0]?.assessment.maxScore ?? 100;

  const draftsHere = (choice && drafts[choice.key]) || {};
  const draftOf = (r: SheetRow): Draft => draftsHere[r.studentId] ?? { score: r.score === null ? "" : String(r.score), remarks: r.remarks ?? "" };
  const setDraft = (studentId: string, d: Draft) => {
    if (!choice) return;
    setNotice(null);
    setDrafts((all) => ({ ...all, [choice.key]: { ...(all[choice.key] ?? {}), [studentId]: d } }));
  };
  const perSheet = sheets.map((s) => ({ sheet: s, ...markChanges(s.rows, draftsHere, s.assessment.maxScore) }));
  const changeCount = perSheet.reduce((n, p) => n + p.changes.length, 0);
  const problems = Object.assign({}, ...perSheet.map((p) => p.problems)) as Record<string, string>;
  const problemCount = Object.keys(problems).length;
  const marked = sheets.reduce((n, s) => n + s.rows.filter((r) => r.score !== null).length, 0);
  const total = sheets.reduce((n, s) => n + s.rows.length, 0);

  const discard = () => {
    if (!choice) return;
    setDrafts((all) => {
      const { [choice.key]: _, ...rest } = all;
      return rest;
    });
    saveTask.setError(null);
  };

  const save = () =>
    saveTask.run(async () => {
      if (!choice) return;
      setNotice(null);
      if (problemCount) return `Fix the marks shown in red first (from 0 to ${maxScore}).`;
      let saved = 0;
      let cleared = 0;
      try {
        // One save per stream's copy; each is all-or-nothing
        for (const p of perSheet) {
          if (!p.changes.length) continue;
          const res = await gradesApi.saveMarks(schoolId, { assessmentId: p.sheet.assessment.id, marks: p.changes });
          if (!res.ok) {
            const where = p.sheet.assessment.stream ? ` for ${p.sheet.assessment.stream}` : "";
            return `Couldn't save the marks${where}: ${await errorMessage(res, "please try again.")}${saved || cleared ? " Marks for the other streams were saved." : ""}`;
          }
          const body: { saved: number; cleared: number } = await res.json();
          saved += body.saved;
          cleared += body.cleared;
          // Saved: this sheet's edits are done
          const savedIds = new Set(p.changes.map((c) => c.studentId));
          setDrafts((all) => {
            const mine = { ...(all[choice.key] ?? {}) };
            savedIds.forEach((id) => delete mine[id]);
            return { ...all, [choice.key]: mine };
          });
        }
      } catch {
        return offline;
      } finally {
        await qc.invalidateQueries({ queryKey: ["mark-sheet", schoolId] });
        qc.invalidateQueries({ queryKey: ["results"] });
      }
      const parts = [saved && `${saved} mark${saved === 1 ? "" : "s"} saved`, cleared && `${cleared} cleared`].filter(Boolean);
      setNotice({ ok: true, text: `${parts.join(", ") || "Nothing to save"}.` });
    });

  const rows = perSheet.flatMap((p) => p.sheet.rows.map((r) => ({ row: r, stream: p.sheet.assessment.stream })));

  return (
    <Card className="border-slate-200">
      <div className="space-y-4 p-4 md:p-6">
        <div className="grid grid-cols-2 items-end gap-2 md:grid-cols-4 md:gap-4">
          <div className="space-y-2">
            <Label>Academic Year</Label>
            <Select value={sel.yearId} onValueChange={(v) => setSel((p) => ({ ...p, yearId: v, termId: "", assessmentKey: "" }))}>
              <SelectTrigger loading={schoolYears.isLoading}><SelectValue placeholder="Select year" /></SelectTrigger>
              <SelectContent>
                {schoolYears.years.length ? schoolYears.years.map((y: any) => (
                  <SelectItem key={y.id} value={y.id}>
                    {y.name}
                    {isActiveYear(y) && <span className="ml-2 font-semibold text-green-600">(Active)</span>}
                  </SelectItem>
                )) : <div className="px-4 py-2 text-sm text-gray-500">No academic years yet. Add one in Academic structure.</div>}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Term</Label>
            <Select value={sel.termId} onValueChange={(v) => setSel((p) => ({ ...p, termId: v, assessmentKey: "" }))}>
              <SelectTrigger loading={schoolYears.isLoading}><SelectValue placeholder="Select term" /></SelectTrigger>
              <SelectContent>
                {schoolYears.termsFor(sel.yearId).length ? schoolYears.termsFor(sel.yearId).map((t: any) => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                )) : <div className="px-4 py-2 text-sm text-gray-500">No terms available</div>}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Class</Label>
            <Select value={sel.classKey} onValueChange={(v) => setSel((p) => ({ ...p, classKey: v, assessmentKey: "" }))}>
              <SelectTrigger loading={structureLoading}><SelectValue placeholder="Select class" /></SelectTrigger>
              <SelectContent>
                {groups.length ? groups.map((g) => (
                  <SelectItem key={g.key} value={g.key}>
                    {g.label}
                    {g.isStreams && <span className="ml-2 text-xs text-slate-500">({g.items.length} streams)</span>}
                  </SelectItem>
                )) : <div className="px-4 py-2 text-sm text-gray-500">No classes yet</div>}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Assessment</Label>
            <Select value={sel.assessmentKey} onValueChange={(v) => { setNotice(null); saveTask.setError(null); setSel((p) => ({ ...p, assessmentKey: v })); }} disabled={!group}>
              <SelectTrigger loading={structureLoading}><SelectValue placeholder={group ? "Select assessment" : "Select a class first"} /></SelectTrigger>
              <SelectContent>
                {choices.length ? choices.map((c) => (
                  <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>
                )) : (
                  <div className="px-4 py-2 text-sm text-gray-500">
                    No assessments for this class in the selected term. Create them on the Subjects page.
                  </div>
                )}
              </SelectContent>
            </Select>
          </div>
        </div>

        {!choice ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-dashed border-slate-200 p-6 text-sm text-slate-500">
            <span>Pick a class and an assessment to see and enter its marks.</span>
            <Button variant="ghost" size="sm" disabled={structureLoading} onClick={() => schoolId && fetchStructure(schoolId)} title="Reload classes and assessments">
              <RefreshCw className={`h-4 w-4 ${structureLoading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        ) : loading ? (
          <div className="space-y-2 animate-pulse">
            {[...Array(6)].map((_, i) => <div key={i} className="h-9 rounded bg-slate-100" />)}
          </div>
        ) : loadError ? (
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">{loadError.message}</p>
        ) : total === 0 ? (
          <p className="rounded-md border border-dashed border-slate-200 p-6 text-sm text-slate-500">
            No students in {group?.label} this year. Enroll students on the Students page.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
              <span>
                {marked} of {total} marked · out of {maxScore}
                {changeCount > 0 && <span className="ml-2 font-medium text-amber-700">{changeCount} unsaved change{changeCount === 1 ? "" : "s"}</span>}
              </span>
              <div className="flex gap-2">
                {(changeCount > 0 || problemCount > 0) && (
                  <Button variant="ghost" size="sm" disabled={saveTask.busy} onClick={discard}>Discard changes</Button>
                )}
                <Button size="sm" disabled={saveTask.busy || (changeCount === 0 && problemCount === 0)} onClick={save}>
                  {saveTask.busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Save marks
                </Button>
              </div>
            </div>
            {saveTask.error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">{saveTask.error}</p>}
            {notice && !saveTask.error && (
              <p className={`rounded-md p-3 text-sm ${notice.ok ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`} role="status">{notice.text}</p>
            )}
            <div className="max-h-[calc(100vh-24rem)] overflow-auto rounded-md border border-slate-200">
              <table className="w-full table-auto border-collapse text-left text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50">
                  <tr>
                    <th className="px-3 py-2 font-medium">Student</th>
                    <th className="px-3 py-2 font-medium">Reg / Student No</th>
                    {multiStream && <th className="px-3 py-2 font-medium">Stream</th>}
                    <th className="px-3 py-2 font-medium">Mark</th>
                    <th className="px-3 py-2 font-medium">%</th>
                    <th className="px-3 py-2 font-medium">Grade</th>
                    <th className="px-3 py-2 font-medium">Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ row, stream }) => {
                    const d = draftOf(row);
                    const changed = !!draftsHere[row.studentId] && (d.score !== (row.score === null ? "" : String(row.score)) || d.remarks !== (row.remarks ?? ""));
                    return (
                      <tr key={row.studentId} className={`border-t ${changed ? "bg-amber-50/60" : ""}`}>
                        <td className="px-3 py-1.5">{row.name || "—"}</td>
                        <td className="px-3 py-1.5 text-slate-500">{row.regNo || row.studentNo || "—"}</td>
                        {multiStream && <td className="px-3 py-1.5 text-slate-500">{stream ?? "—"}</td>}
                        <td className="px-3 py-1.5">
                          <Input
                            inputMode="decimal"
                            aria-label={`Mark for ${row.name}`}
                            className={`h-8 w-20 ${problems[row.studentId] ? "border-red-500" : ""}`}
                            value={d.score}
                            disabled={saveTask.busy}
                            placeholder="—"
                            onChange={(e) => setDraft(row.studentId, { ...d, score: e.target.value })}
                          />
                          {problems[row.studentId] && <p className="mt-1 text-xs text-red-600">{problems[row.studentId]}</p>}
                        </td>
                        <td className="px-3 py-1.5 text-slate-500">{changed || row.percentage === null ? "—" : `${Math.round(row.percentage)}%`}</td>
                        <td className="px-3 py-1.5 text-slate-500">{changed ? "—" : row.letterGrade ?? "—"}</td>
                        <td className="px-3 py-1.5">
                          <Input
                            aria-label={`Remark for ${row.name}`}
                            className="h-8 min-w-[8rem]"
                            value={d.remarks}
                            disabled={saveTask.busy}
                            onChange={(e) => setDraft(row.studentId, { ...d, remarks: e.target.value })}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-500">Empty a mark and save to clear it. Percentage and grade update after saving.</p>
          </>
        )}
      </div>
    </Card>
  );
}
