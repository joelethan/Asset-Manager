import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, GraduationCap, Repeat, TrendingUp, XCircle } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { OptimizedImage } from "@/components/common/OptimizedImage";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useStructure } from "@/context/StructureContext";
import { useTenant } from "@/context/TenantContext";
import { useToast } from "@/hooks/use-toast";
import { promotionsApi, type PromotionDecision, type PromotionPreview, type PromotionResult } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";

const ymd = (d: Date | string) => new Date(d).toISOString().slice(0, 10);
/** The day a move takes effect: the start of the new year, or today if that year has already begun. */
const startOf = (y: { start_date: string; end_date: string }) =>
  ymd(new Date(Math.max(+new Date(y.start_date), Math.min(Date.now(), +new Date(y.end_date)))));

/** Year-end: move a whole class up, keep repeaters back, and complete the final class of a level. */
export default function Promotions() {
  const { selectedTenant } = useTenant();
  const schoolId = selectedTenant?.id;
  const { structure, structureSchoolId, fetchStructure } = useStructure();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Load this school's years and classes (also after switching school)
  useEffect(() => {
    if (schoolId && (!structure || structureSchoolId !== schoolId)) fetchStructure(schoolId);
  }, [schoolId, structure, structureSchoolId, fetchStructure]);

  const years = useMemo(
    () => [...((structure?.years ?? []) as any[])].sort((a, b) => +new Date(a.start_date) - +new Date(b.start_date)),
    [structure],
  );
  const classes = useMemo(
    () => [...((structure?.definitionsOptions ?? []) as any[])].filter((c) => !c.is_archived).sort((a, b) => a.ordinal - b.ordinal),
    [structure],
  );

  // The current academic year: the one the school marked Active, else the one running today, else the latest
  const currentYearId = useMemo(() => {
    if (!years.length) return "";
    const now = Date.now();
    return (
      years.find((y) => y.status === "active") ??
      years.find((y) => +new Date(y.start_date) <= now && now <= +new Date(y.end_date)) ??
      years[years.length - 1]
    ).id;
  }, [years]);
  const [fromYearId, setFromYearId] = useState("");
  // Pre-select it, and again whenever the chosen year isn't one of this school's (e.g. after switching school)
  useEffect(() => {
    if (currentYearId && !years.some((y) => y.id === fromYearId)) setFromYearId(currentYearId);
  }, [currentYearId, years, fromYearId]);
  const [classId, setClassId] = useState("");

  const { data: preview, isFetching } = useQuery({
    queryKey: ["promotion-preview", fromYearId, classId],
    enabled: !!fromYearId && !!classId,
    queryFn: async (): Promise<PromotionPreview> => {
      const res = await promotionsApi.preview(fromYearId, classId);
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't load the class."));
      return res.json();
    },
  });

  const completes = preview?.outcome === "COMPLETE";
  const mainAction: PromotionDecision["action"] = completes ? "COMPLETE" : "PROMOTE";

  const [toYearId, setToYearId] = useState("");
  const [date, setDate] = useState("");
  const [choices, setChoices] = useState<Record<string, PromotionDecision["action"]>>({});
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [results, setResults] = useState<PromotionResult[] | null>(null);

  // Reset choices whenever a class loads: everyone gets the main action
  useEffect(() => {
    if (!preview) return;
    setChoices(Object.fromEntries(preview.students.map((s) => [s.studentId, mainAction])));
    const first = preview.targetYears[0];
    setToYearId(first?.id ?? "");
    setDate(completes || !first ? ymd(preview.fromYear.end_date) : startOf(first));
  }, [preview]); // eslint-disable-line react-hooks/exhaustive-deps

  const toYear = preview?.targetYears.find((y) => y.id === toYearId);
  const placedThere = (s: PromotionPreview["students"][number]) => s.placedIn.find((p) => p.yearId === toYearId);
  const movable = preview?.students.filter((s) => !placedThere(s)) ?? [];
  const decisions = movable.map((s) => ({ studentId: s.studentId, action: choices[s.studentId] ?? mainAction }));
  const count = (a: PromotionDecision["action"]) => decisions.filter((d) => d.action === a).length;
  const needsYear = decisions.some((d) => d.action !== "COMPLETE");
  const blocker = !preview
    ? null
    : !preview.students.length
      ? null
      : needsYear && !preview.targetYears.length
        ? `There's no academic year after ${preview.fromYear.name} yet. Add it in Academic Structure first.`
        : null;

  const setAll = (action: PromotionDecision["action"]) => setChoices(Object.fromEntries(movable.map((s) => [s.studentId, action])));

  const apply = async () => {
    if (!preview) return;
    setSaving(true);
    const res = await promotionsApi.apply({
      fromYearId: preview.fromYear.id,
      fromDefinitionId: preview.fromClass.id,
      toYearId: needsYear ? toYearId : undefined,
      actionDate: new Date(`${date}T00:00:00Z`).toISOString(),
      decisions,
    });
    setSaving(false);
    setConfirming(false);
    if (!res.ok) {
      toast({ title: "Couldn't apply the changes", description: await errorMessage(res, "Please try again."), variant: "destructive" });
      return;
    }
    const body: { done: number; failed: number; results: PromotionResult[] } = await res.json();
    setResults(body.results);
    toast({
      title: body.failed ? `${body.done} done, ${body.failed} need attention` : `Done: ${body.done} student${body.done === 1 ? "" : "s"} moved`,
      variant: body.failed ? "destructive" : undefined,
    });
    await queryClient.invalidateQueries({ queryKey: ["promotion-preview"] });
  };

  const actionLabel = (a: PromotionDecision["action"]) => (a === "PROMOTE" ? "Promote" : a === "COMPLETE" ? "Complete" : "Repeat");

  return (
    <AppLayout title="Promotions" description="Move a class up at the end of the year." breadcrumbs={[{ label: "Promotions" }]}>
      <div className="space-y-4">
        {/* Choose the class */}
        <Card className="border-slate-200">
          <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pr-year">Academic year finishing</Label>
              <Select value={fromYearId} onValueChange={(v) => { setFromYearId(v); setResults(null); }}>
                <SelectTrigger id="pr-year">
                  <SelectValue placeholder="Choose a year" />
                </SelectTrigger>
                <SelectContent>
                  {years.map((y) => (
                    <SelectItem key={y.id} value={y.id}>
                      {y.name}
                      {y.status === "active" && <span className="ml-2 text-green-600 font-semibold">(Active)</span>}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pr-class">Class</Label>
              <Select value={classId} onValueChange={(v) => { setClassId(v); setResults(null); }}>
                <SelectTrigger id="pr-class">
                  <SelectValue placeholder="Choose a class" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                      {c.level ? <span className="ml-1 text-slate-400">· {c.level}</span> : null}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {results && <ResultsPanel results={results} onClose={() => setResults(null)} />}

        {!classId ? (
          <Empty icon={<TrendingUp className="h-8 w-8 text-slate-300" />} title="Promote a class" text="Choose the year that's finishing and a class. Everyone moves up together; you mark the few who repeat." />
        ) : isFetching && !preview ? (
          <Card className="border-slate-200"><CardContent className="space-y-3 pt-6">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</CardContent></Card>
        ) : preview && !preview.students.length ? (
          <Empty
            icon={<GraduationCap className="h-8 w-8 text-slate-300" />}
            title={`No students left in ${preview.fromClass.name} for ${preview.fromYear.name}`}
            text="Either nobody is enrolled, or they've all been moved already."
          />
        ) : preview ? (
          <Card className="border-slate-200">
            <CardContent className="space-y-5 pt-6">
              {/* What happens */}
              <div className={`flex flex-wrap items-center gap-3 rounded-lg p-4 text-sm ${completes ? "bg-amber-50 text-amber-900" : "bg-slate-50"}`}>
                <span className="font-semibold">{preview.fromClass.name} · {preview.fromYear.name}</span>
                {completes ? (
                  <span>
                    is the last class of {preview.fromClass.level ?? "its level"}: students <strong>complete</strong> it. Mark anyone who repeats.
                  </span>
                ) : (
                  <>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                    <span className="font-semibold text-emerald-700">{preview.nextClass?.name} · {toYear?.name ?? "—"}</span>
                  </>
                )}
              </div>

              {blocker ? (
                <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">{blocker}</p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {needsYear && (
                    <div className="space-y-1.5">
                      <Label htmlFor="pr-to">New academic year</Label>
                      <Select value={toYearId} onValueChange={(v) => { setToYearId(v); const y = preview.targetYears.find((t) => t.id === v); if (y) setDate(startOf(y)); }}>
                        <SelectTrigger id="pr-to"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {preview.targetYears.map((y) => <SelectItem key={y.id} value={y.id}>{y.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor="pr-date">{needsYear ? "Takes effect on" : "Completed on"}</Label>
                    <Input id="pr-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                  </div>
                </div>
              )}

              {/* Students */}
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-slate-600">
                    {preview.students.length} student{preview.students.length === 1 ? "" : "s"} · mark anyone who repeats
                  </p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setAll(mainAction)}>All {actionLabel(mainAction).toLowerCase()}</Button>
                    <Button size="sm" variant="ghost" onClick={() => setAll("RETAIN")}>All repeat</Button>
                  </div>
                </div>
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {preview.students.map((s) => {
                    const placed = placedThere(s);
                    const choice = choices[s.studentId] ?? mainAction;
                    return (
                      <li key={s.studentId} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100">
                          {s.avatarUrl ? (
                            <OptimizedImage src={s.avatarUrl} width={32} faces alt="" className="h-full w-full object-cover" />
                          ) : (
                            <span className="text-xs font-bold text-slate-400">{s.firstName?.charAt(0)}{s.lastName?.charAt(0)}</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium text-slate-900">{s.firstName} {s.lastName}</div>
                          <div className="text-xs text-slate-500">{s.studentNo}{s.regNo ? ` · ${s.regNo}` : ""}</div>
                        </div>
                        {placed ? (
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">Already in {placed.className} · {toYear?.name}</span>
                        ) : (
                          <div className="inline-flex rounded-md border border-slate-200 p-0.5 text-xs" role="radiogroup" aria-label={`Decision for ${s.firstName}`}>
                            {[mainAction, "RETAIN" as const].map((a) => (
                              <button
                                key={a}
                                type="button"
                                role="radio"
                                aria-checked={choice === a}
                                onClick={() => setChoices((c) => ({ ...c, [s.studentId]: a }))}
                                className={`rounded px-3 py-1 font-medium transition ${
                                  choice === a ? (a === "RETAIN" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800") : "text-slate-500 hover:text-slate-800"
                                }`}
                              >
                                {a === "RETAIN" ? <Repeat className="mr-1 inline h-3 w-3" /> : null}
                                {actionLabel(a)}
                              </button>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="text-sm text-slate-600">
                  {count(mainAction)} {completes ? "complete" : "promote"} · {count("RETAIN")} repeat
                  {movable.length < preview.students.length ? ` · ${preview.students.length - movable.length} already placed` : ""}
                </p>
                <Button disabled={!!blocker || !decisions.length || !date || saving} onClick={() => setConfirming(true)}>
                  Review and apply
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apply year-end changes?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-1 text-sm">
                {count("PROMOTE") > 0 && <p>{count("PROMOTE")} move up to {preview?.nextClass?.name} ({toYear?.name}).</p>}
                {count("COMPLETE") > 0 && <p>{count("COMPLETE")} complete {preview?.fromClass.name}.</p>}
                {count("RETAIN") > 0 && <p>{count("RETAIN")} repeat {preview?.fromClass.name} ({toYear?.name}).</p>}
                <p className="pt-2 text-slate-500">Each student is handled on their own; anyone who can't be moved is listed afterwards.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={saving} onClick={(e) => { e.preventDefault(); void apply(); }}>
              {saving ? "Applying…" : "Apply"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}

function Empty({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      <div className="mb-3">{icon}</div>
      <h3 className="font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-500">{text}</p>
    </div>
  );
}

function ResultsPanel({ results, onClose }: { results: PromotionResult[]; onClose: () => void }) {
  const failed = results.filter((r) => !r.ok);
  return (
    <Card className={failed.length ? "border-amber-200" : "border-emerald-200"}>
      <CardContent className="pt-6 text-sm">
        <div className="mb-3 flex items-center justify-between">
          <p className="font-semibold text-slate-900">
            {results.length - failed.length} done{failed.length ? `, ${failed.length} need attention` : ""}
          </p>
          <Button size="sm" variant="ghost" onClick={onClose}>Dismiss</Button>
        </div>
        <ul className="space-y-1.5">
          {[...failed, ...results.filter((r) => r.ok)].map((r, i) => (
            <li key={`${r.studentId}-${i}`} className="flex items-start gap-2">
              {r.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />}
              <span><strong className="font-medium">{r.name}</strong>: {r.message}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
