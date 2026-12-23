import { useDefaultYearTerm, useSchoolYears } from "@/hooks/use-school-years";
import { openPdf } from "@/lib/open-pdf";
import { isActiveYear } from "@/lib/academic-years";
import { useSessionState } from "@/hooks/use-session-state";
import SubmitButton from "@/components/common/SubmitButton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useStructure } from "@/context/StructureContext";
import { groupForPicking } from "@/lib/streams";
import { useTenant } from "@/context/TenantContext";
import { gradesApi, reportCardsApi } from "@/lib/api";
import { getTask, runTask, useTask, useTasksVersion } from "@/lib/pending-tasks";
import { errorMessage } from "@/lib/chat-stream";
import { AlertCircle, ClipboardList, FileDown, FileText, Loader2, Search, Users } from "lucide-react";
import React, { useState } from "react";
import { Controller, useForm } from "react-hook-form";

const ClassroomResults: React.FC = () => {
    const {
        structure,
        byDefinitionSelects,
        setByDefinitionSelects,
        byDefinitionResult,
        setByDefinitionResult
    } = useStructure();
    const { selectedTenant } = useTenant();
    // Kept app-wide: leaving the page and coming back still shows a load or print in progress
    const sid = selectedTenant?.id ?? "";
    const loadTask = useTask(`results:by-class:load:${sid}`);
    const isLoading = loadTask.busy;
    const error = loadTask.error;
    const printTask = useTask(`results:by-class:print:${sid}`);
    useTasksVersion(); // per-student report cards below read their own task
    /** Show one stream of the class ("" = all streams) */
    const [streamFilter, setStreamFilter] = useState("");
    /** Report cards: the whole class printing, or one student's (by id), and what went wrong */
    const printingClass = printTask.busy;
    const studentTaskKey = (studentId: string) => `results:report-card:${sid}:${studentId}`;
    const [studentPrintError, setStudentPrintError] = useState<string | null>(null);
    const printError = printTask.error ?? studentPrintError;

    // Same year list as every other page; start on the current year and term.
    const schoolYears = useSchoolYears(selectedTenant?.id);
    useDefaultYearTerm(
        schoolYears,
        byDefinitionSelects?.yearId,
        (v) => setByDefinitionSelects((prev: any) => ({ ...prev, yearId: v, termId: "" })),
        byDefinitionSelects?.termId,
        (v) => setByDefinitionSelects((prev: any) => ({ ...prev, termId: v })),
    );
    // Whole classes: a class split into streams is listed once (its results cover all its streams)
    const wholeClasses = groupForPicking((structure?.definitionsOptions ?? []) as any[]).map((g) => ({
        id: g.key,
        name: g.label,
        streams: g.isStreams ? g.items.length : 0,
    }));
    const hasStreams = Array.isArray(byDefinitionResult?.results) && byDefinitionResult.results.some((r: any) => r.stream);
    const streamNames: string[] = hasStreams
        ? Array.from(new Set<string>(byDefinitionResult.results.map((r: any) => r.stream).filter(Boolean))).sort()
        : [];
    // A stream from a previously loaded class doesn't apply
    const activeStream = streamNames.includes(streamFilter) ? streamFilter : "";
    /** Save or open a PDF from the server; returns an error message, or null when it worked */
    const handlePdf = async (res: Response, fallbackName: string, open: boolean): Promise<string | null> => {
        if (!res.ok) return errorMessage(res, "Couldn't make the report card. Please try again.");
        const name = res.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? fallbackName;
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement("a");
        a.href = url;
        if (open) { a.target = "_blank"; a.rel = "noopener noreferrer"; } else a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        return null;
    };
    const offline = "Couldn't reach the server. Check your connection and try again.";
    const printClass = () => {
        const sel = byDefinitionSelects ?? {};
        setStudentPrintError(null);
        return printTask.run(async () => {
            try {
                const res = await reportCardsApi.downloadForClass(schoolId, sel.yearId, sel.termId, sel.definitionId, activeStream || undefined);
                return await handlePdf(res, "report-cards.pdf", false);
            } catch {
                return offline;
            }
        });
    };
    const printStudent = (student: any) => {
        const sel = byDefinitionSelects ?? {};
        printTask.setError(null);
        setStudentPrintError(null);
        return runTask(studentTaskKey(student.id), async () => {
            try {
                const res = await reportCardsApi.downloadByIdentity(schoolId, sel.yearId, sel.termId, student.student_no || student.reg_no);
                if (!res.ok) {
                    setStudentPrintError(await errorMessage(res, "Couldn't make the report card. Please try again."));
                    return;
                }
                const name = res.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "report-card.pdf";
                openPdf(await res.blob(), name);
            } catch {
                setStudentPrintError(offline);
            }
        });
    };
    const shownResults: any[] = Array.isArray(byDefinitionResult?.results)
        ? byDefinitionResult.results.filter((r: any) => !activeStream || r.stream === activeStream)
        : [];
    if (!selectedTenant) return null;

    const schoolId = selectedTenant.id;
    // Names for the selected class, year and term (for the messages below)
    const names = {
        className: wholeClasses.find((d) => d.id === byDefinitionSelects?.definitionId)?.name ?? "this class",
        yearName: (structure?.years as any[] | undefined)?.find((y) => String(y.id) === byDefinitionSelects?.yearId)?.name ?? "this year",
        termName: (structure?.terms as any[] | undefined)?.find((t) => String(t.id) === byDefinitionSelects?.termId)?.name ?? "this term",
    };
    const { control, handleSubmit, formState: { errors }, setValue, watch } = useForm({
        defaultValues: {
            yearId: byDefinitionSelects?.yearId || "",
            termId: byDefinitionSelects?.termId || "",
            definitionId: byDefinitionSelects?.definitionId || "",
        },
    });

    // Keep form in sync with context
    React.useEffect(() => {
        setValue("yearId", byDefinitionSelects?.yearId || "");
        setValue("termId", byDefinitionSelects?.termId || "");
        setValue("definitionId", byDefinitionSelects?.definitionId || "");
    }, [byDefinitionSelects, setValue]);

    // Update context when form changes
    React.useEffect(() => {
        const subscription = watch((values) => {
            setByDefinitionSelects((prev: any) => ({ ...prev, ...values }));
        });
        return () => subscription.unsubscribe();
    }, [watch, setByDefinitionSelects]);

    // The results go into shared state, so they arrive even if the page was left meanwhile
    const onSubmit = (data: any) => {
        setByDefinitionSelects((prev: any) => ({ ...prev, ...data }));
        return loadTask.run(async () => {
            setByDefinitionResult(null);
            try {
                const response = await gradesApi.resultsByClassroom(schoolId, data.yearId, data.termId, data.definitionId);
                if (!response.ok) {
                    setByDefinitionResult({});
                    return await errorMessage(response, "Couldn't load the results. Please try again.");
                }
                setByDefinitionResult(await response.json());
            } catch {
                setByDefinitionResult({});
                return "Couldn't load the results. Check your connection and try again.";
            }
        });
    };

    // Loads by itself once year, term and class are picked (and again when one changes); coming
    // back to the page shows the results already loaded instead of fetching them again
    const sel = byDefinitionSelects ?? {};
    const wantKey = sel.yearId && sel.termId && sel.definitionId ? `${schoolId}|${sel.yearId}|${sel.termId}|${sel.definitionId}` : "";
    const [loadedKey, setLoadedKey] = useSessionState(`atom:results:by-class:loaded:${schoolId}`, "");
    React.useEffect(() => {
        if (!wantKey || wantKey === loadedKey || loadTask.busy) return;
        setLoadedKey(wantKey);
        void onSubmit({ yearId: sel.yearId, termId: sel.termId, definitionId: sel.definitionId });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [wantKey]);

    return (
        <Card className="border-slate-200">
            <form onSubmit={handleSubmit(onSubmit)}>
                <div className="flex flex-row gap-4 items-end px-6 py-6">
                    <div className="space-y-2 flex-1 min-w-0">
                        <Label htmlFor="year">Academic Year</Label>
                        <Controller
                            name="yearId"
                            control={control}
                            rules={{ required: "Select academic year" }}
                            render={({ field }) => (
                                <Select value={field.value} onValueChange={field.onChange}>
                                    <SelectTrigger loading={schoolYears.isLoading}>
                                        <SelectValue placeholder="Select academic year" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {schoolYears.years.length > 0 ? (
                                            schoolYears.years.map(year => (
                                                <SelectItem key={year.id} value={year.id}>
                                                    {year.name || `Year ${year.id}`}
                                                    {isActiveYear(year) && (
                                                        <span className="ml-2 text-green-600 font-semibold">(Active)</span>
                                                    )}
                                                </SelectItem>
                                            ))
                                        ) : (
                                            <div className="px-4 py-2 text-sm text-gray-500">No academic years yet. Add one in Academic structure.</div>
                                        )}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.yearId && <p className="text-sm text-red-500">{errors.yearId.message as string}</p>}
                    </div>
                    <div className="space-y-2 flex-1 min-w-0">
                        <Label htmlFor="term">Term</Label>
                        <Controller
                            name="termId"
                            control={control}
                            rules={{ required: "Select term" }}
                            render={({ field }) => (
                                <Select value={field.value} onValueChange={field.onChange}>
                                    <SelectTrigger loading={schoolYears.isLoading}>
                                        <SelectValue placeholder="Select term" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {schoolYears.termsFor(byDefinitionSelects?.yearId).length > 0 ? (
                                            schoolYears.termsFor(byDefinitionSelects?.yearId).map(term => (
                                                <SelectItem key={term.id} value={term.id}>{term.name}</SelectItem>
                                            ))
                                        ) : (
                                            <div className="px-4 py-2 text-sm text-gray-500">No terms available</div>
                                        )}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.termId && <p className="text-sm text-red-500">{errors.termId.message as string}</p>}
                    </div>
                    <div className="space-y-2 flex-1 min-w-0">
                        <Label htmlFor="term">Classroom</Label>
                        <Controller
                            name="definitionId"
                            control={control}
                            rules={{ required: "Select classroom" }}
                            render={({ field }) => (
                                <Select value={field.value} onValueChange={field.onChange}>
                                    <SelectTrigger loading={schoolYears.isLoading}>
                                        <SelectValue placeholder="Select classroom" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {wholeClasses.length > 0 ? (
                                            wholeClasses.map((c) => (
                                                <SelectItem key={c.id} value={c.id}>
                                                    {c.name}
                                                    {c.streams > 1 && <span className="ml-1.5 text-slate-500">· {c.streams} streams</span>}
                                                </SelectItem>
                                            ))
                                        ) : (
                                            <div className="px-4 py-2 text-sm text-gray-500">No classes available</div>
                                        )}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.definitionId && <p className="text-sm text-red-500">{errors.definitionId.message as string}</p>}
                    </div>
                    <SubmitButton text="Reload" loading={isLoading} />
                </div>
            </form>

            {/* Loading Skeleton Table */}
            {isLoading && (
                <div className="px-6 pb-6">
                    <div className="overflow-x-auto animate-pulse">
                        <table className="w-full text-left table-auto border-collapse">
                            <thead>
                                <tr className="bg-gray-100">
                                    <th className="px-3 py-2 text-sm font-medium">Student</th>
                                    <th className="px-3 py-2 text-sm font-medium">Reg No</th>
                                    {[...Array(4)].map((_, i) => (
                                        <th key={i} className="px-3 py-2 text-sm font-medium">
                                            <div className="h-4 bg-gray-200 rounded w-24" />
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {[...Array(4)].map((_, rowIdx) => (
                                    <tr key={rowIdx} className="border-t">
                                        <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-28" /></td>
                                        <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-20" /></td>
                                        {[...Array(4)].map((_, colIdx) => (
                                            <td key={colIdx} className="px-3 py-2">
                                                <div className="space-y-1">
                                                    <div className="h-3 bg-gray-200 rounded w-14" />
                                                    <div className="h-3 bg-gray-200 rounded w-10" />
                                                    <div className="h-3 bg-gray-200 rounded w-12" />
                                                </div>
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Results Table */}
            {!isLoading &&
                byDefinitionResult &&
                Array.isArray(byDefinitionResult.assessments) &&
                byDefinitionResult.assessments.length > 0 &&
                Array.isArray(byDefinitionResult.results) &&
                byDefinitionResult.results.length > 0 && (
                    <div className="px-6 pb-6">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                        {streamNames.length > 1 ? (
                            <div className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Show stream">
                                <span className="text-slate-500">Show:</span>
                                {["", ...streamNames].map((st) => (
                                    <Button
                                        key={st || "all"}
                                        type="button"
                                        size="sm"
                                        variant={activeStream === st ? "default" : "outline"}
                                        onClick={() => setStreamFilter(st)}
                                    >
                                        {st || "All streams"}
                                        <span className="ml-1.5 opacity-70">
                                            {st ? byDefinitionResult.results.filter((r: any) => r.stream === st).length : byDefinitionResult.results.length}
                                        </span>
                                    </Button>
                                ))}
                            </div>
                        ) : <span />}
                            <Button type="button" onClick={printClass} disabled={printingClass} aria-busy={printingClass}>
                                {printingClass ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />}
                                {printingClass
                                    ? `Making ${shownResults.length} report cards…`
                                    : `Report cards${activeStream ? ` · ${activeStream}` : ""} (${shownResults.length})`}
                            </Button>
                        </div>
                        {printError && (
                            <p className="mb-3 rounded-md bg-red-50 p-3 text-sm text-red-700">{printError}</p>
                        )}
                        <div className="overflow-x-auto">
                            <table className="w-full text-left table-auto border-collapse">
                                <thead>
                                    <tr className="bg-gray-100">
                                        <th className="px-1 py-2 text-sm font-medium"><span className="sr-only">Report card</span></th>
                                        <th className="min-w-[12rem] whitespace-nowrap px-4 py-3 text-sm font-medium">Student</th>
                                        <th className="min-w-[8rem] whitespace-nowrap px-4 py-3 text-sm font-medium">Reg No</th>
                                        {hasStreams && <th className="min-w-[6rem] px-4 py-3 text-sm font-medium">Stream</th>}
                                        {byDefinitionResult.assessments.map((assessment: any) => (
                                            <th key={assessment.id} className="min-w-[11rem] px-4 py-3 align-bottom text-sm font-medium">
                                                {`${assessment?.component?.subject?.name}: ${assessment?.component?.name}` || "-"} <span className="font-normal">({assessment.name})</span>
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {shownResults.map((result: any) => (
                                        <tr key={result.student.id} className="border-t">
                                            <td className="px-1 py-2">
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="ghost"
                                                    title="Open report card"
                                                    aria-label={`Report card for ${result.student.first_name} ${result.student.last_name}`}
                                                    onClick={() => printStudent(result.student)}
                                                    disabled={getTask(studentTaskKey(result.student.id)).busy || !(result.student.student_no || result.student.reg_no)}
                                                >
                                                    {getTask(studentTaskKey(result.student.id)).busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                                                </Button>
                                            </td>
                                            <td className="whitespace-nowrap px-4 py-3 text-sm font-medium">
                                                {result.student.first_name} {result.student.last_name}
                                            </td>
                                            <td className="whitespace-nowrap px-4 py-3 text-sm">{result.student.reg_no || result.student.student_no || result.student.id}</td>
                                            {hasStreams && <td className="whitespace-nowrap px-4 py-3 text-sm">{result.stream ?? "—"}</td>}
                                            {byDefinitionResult.assessments.map((assessment: any) => {
                                                // Find grade for this student and assessment
                                                const grade = result.grades?.find((g: any) => g.assessment?.id === assessment.id);
                                                return (
                                                    <td key={assessment.id} className="px-4 py-3 text-sm">
                                                        {grade ? (
                                                            <div>
                                                                <div>Score: {grade.score}</div>
                                                                {/* <div>%: {grade.percentage}</div> */}
                                                                <div>Grade: {grade.letter_grade}</div>
                                                                <div className="text-xs text-gray-500">{grade.remarks ?? ""}</div>
                                                            </div>
                                                        ) : (
                                                            <span className="text-gray-400">N/A</span>
                                                        )}
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            {/* Empty states: one for each reason there's no table */}
            {!isLoading && <ClassroomResultsEmpty result={byDefinitionResult} error={error} names={names} />}

        </Card>
    );
};

/**
 * Why there's no results table, said plainly:
 * not loaded yet · couldn't load · no students in the class · no assessments for the term.
 */
function ClassroomResultsEmpty({
    result,
    error,
    names,
}: {
    result: any;
    error: string | null;
    names: { className: string; yearName: string; termName: string };
}) {
    const loaded = !!result && (Array.isArray(result.results) || Array.isArray(result.assessments));
    const students = loaded && Array.isArray(result.results) ? result.results.length : 0;
    const assessments = loaded && Array.isArray(result.assessments) ? result.assessments.length : 0;

    let content: { icon: React.ReactNode; title: string; text: string; tone?: "error" } | null = null;
    if (error) {
        content = { icon: <AlertCircle className="h-8 w-8 text-red-300" />, title: "Couldn't load the results", text: error, tone: "error" };
    } else if (!loaded) {
        content = {
            icon: <Search className="h-8 w-8 text-slate-300" />,
            title: "See a class's results",
            text: "Choose an academic year, a term and a classroom, then select Load.",
        };
    } else if (students === 0) {
        content = {
            icon: <Users className="h-8 w-8 text-slate-300" />,
            title: `No students in ${names.className} for ${names.yearName}`,
            text: "Enroll students into this class from Students → Student Enrollments, then their results will show here.",
        };
    } else if (assessments === 0) {
        content = {
            icon: <ClipboardList className="h-8 w-8 text-slate-300" />,
            title: `No assessments for ${names.className} in ${names.termName}`,
            text: `${students} student${students === 1 ? " is" : "s are"} in the class, but no assessments have been set up for this term yet. Add them under Subjects → Create Assessment.`,
        };
    }
    if (!content) return null;
    return (
        <div className="px-6 pb-6">
            <div
                className={`flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 text-center ${
                    content.tone === "error" ? "border-red-200 bg-red-50/40" : "border-slate-300"
                }`}
            >
                <div className="mb-3">{content.icon}</div>
                <h3 className="font-semibold text-slate-900">{content.title}</h3>
                <p className="mt-1 max-w-md text-sm text-slate-500">{content.text}</p>
            </div>
        </div>
    );
}

export default ClassroomResults;
