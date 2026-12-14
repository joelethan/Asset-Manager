import { useDefaultYearTerm, useSchoolYears } from "@/hooks/use-school-years";
import { isActiveYear } from "@/lib/academic-years";
import NoDataComponent from "@/components/common/NoDataComponent";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useStructure } from "@/context/StructureContext";
import { useTenant } from "@/context/TenantContext";
import { errorMessage } from "@/lib/chat-stream";
import { useTask } from "@/lib/pending-tasks";
import { gradesApi, reportCardsApi } from "@/lib/api";
import { getAssessmentTypeLabel } from "@/lib/utils";
import React from "react";
import { Controller, useForm } from "react-hook-form";

const StudentResults: React.FC = () => {
    const {
        structure,
        byStudentSelects,
        setByStudentSelects,
        byStudentResult,
        setByStudentResult
    } = useStructure();
    const { selectedTenant } = useTenant();
    // Kept app-wide: leaving the page and coming back still shows a lookup or report card in progress
    const sid = selectedTenant?.id ?? "";
    const loadTask = useTask(`results:by-student:load:${sid}`);
    const reportTask = useTask(`results:by-student:report:${sid}`);
    const isLoading = loadTask.busy;
    const error = loadTask.error;
    const isGeneratingReport = reportTask.busy;

    // Same year list as every other page; start on the current year and term.
    const schoolYears = useSchoolYears(selectedTenant?.id);
    useDefaultYearTerm(
        schoolYears,
        byStudentSelects?.yearId,
        (v) => setByStudentSelects((prev: any) => ({ ...prev, yearId: v, termId: "" })),
        byStudentSelects?.termId,
        (v) => setByStudentSelects((prev: any) => ({ ...prev, termId: v })),
    );
    if (!selectedTenant) return null;

    const schoolId = selectedTenant.id;
    const { control, handleSubmit, formState: { errors }, setValue, watch } = useForm({
        defaultValues: {
            yearId: byStudentSelects?.yearId || "",
            termId: byStudentSelects?.termId || "",
            identity: byStudentSelects?.identity || "",
        },
    });

    // Keep form in sync with context
    React.useEffect(() => {
        setValue("yearId", byStudentSelects?.yearId || "");
        setValue("termId", byStudentSelects?.termId || "");
        setValue("identity", byStudentSelects?.identity || "");
    }, [byStudentSelects, setValue]);

    // Update context when form changes
    React.useEffect(() => {
        const subscription = watch((values) => {
            setByStudentSelects((prev: any) => ({ ...prev, ...values }));
        });
        return () => subscription.unsubscribe();
    }, [watch, setByStudentSelects]);

    // The results go into shared state, so they arrive even if the page was left meanwhile
    const onSubmit = (data: any) => {
        setByStudentSelects((prev: any) => ({ ...prev, ...data }));
        reportTask.setError(null);
        return loadTask.run(async () => {
            setByStudentResult(null);
            try {
                const response = await gradesApi.resultsByIdentity(schoolId, data.yearId, data.termId, data.identity);
                if (!response.ok) return await errorMessage(response, "Couldn't load the results. Please try again.");
                setByStudentResult(await response.json());
            } catch {
                return "Couldn't load the results. Check your connection and try again.";
            }
        });
    };

    /** Open the student's report card (PDF) in a new tab */
    const handleGenerateReport = () =>
        reportTask.run(async () => {
            if (!byStudentResult?.student?.id || !byStudentSelects?.yearId || !byStudentSelects?.termId) {
                return "Look the student up first.";
            }
            try {
                const response = await reportCardsApi.downloadByIdentity(schoolId, byStudentSelects.yearId, byStudentSelects.termId, byStudentSelects.identity);
                if (!response.ok) return await errorMessage(response, "Couldn't make the report card. Please try again.");
                const url = URL.createObjectURL(await response.blob());
                const link = document.createElement("a");
                link.href = url;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                document.body.appendChild(link);
                link.click();
                link.remove();
                // Kept a while so the preview tab can load (and be downloaded from)
                setTimeout(() => URL.revokeObjectURL(url), 60_000);
            } catch {
                return "Couldn't reach the server. Check your connection and try again.";
            }
        });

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
                                    <SelectTrigger>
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
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select term" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {schoolYears.termsFor(byStudentSelects?.yearId).length > 0 ? (
                                            schoolYears.termsFor(byStudentSelects?.yearId).map(term => (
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
                        <Label htmlFor="identity">Student Identity</Label>
                        <Controller
                            name="identity"
                            control={control}
                            rules={{ required: "Enter student identity" }}
                            render={({ field }) => (
                                <Input
                                    id="identity"
                                    placeholder="Enter student number or reg no"
                                    {...field}
                                />
                            )}
                        />
                        {errors.identity && <p className="text-xs text-red-500 mt-1">{errors.identity.message as string}</p>}
                    </div>
                    <div className="flex items-end h-full">
                        <button
                            type="submit"
                            className="px-6 py-2 rounded-md bg-blue-600 text-white font-semibold shadow hover:bg-blue-700 transition flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                            disabled={isLoading}
                        >
                            {isLoading && (
                                <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>
                                </svg>
                            )}
                            {isLoading ? "Loading..." : "Submit"}
                        </button>
                    </div>
                </div>
            </form>
            <div className="px-6 pb-6">
                {isLoading && (
                    <div className="overflow-x-auto animate-pulse">
                        <table className="w-full text-left table-auto border-collapse">
                            <thead>
                                <tr className="bg-gray-100">
                                    <th className="px-3 py-2 text-sm font-medium">Subject</th>
                                    <th className="px-3 py-2 text-sm font-medium">Assessment</th>
                                    <th className="px-3 py-2 text-sm font-medium">Score</th>
                                    <th className="px-3 py-2 text-sm font-medium">%age</th>
                                    <th className="px-3 py-2 text-sm font-medium">Grade</th>
                                    <th className="px-3 py-2 text-sm font-medium">Remarks</th>
                                </tr>
                            </thead>
                            <tbody>
                                {[...Array(4)].map((_, i) => (
                                    <tr key={i} className="border-t">
                                        <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-24" /></td>
                                        <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-24" /></td>
                                        <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-12" /></td>
                                        <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-12" /></td>
                                        <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-10" /></td>
                                        <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-20" /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                {error && (
                    <div className="text-sm text-red-600 mt-4">{error}</div>
                )}
                {byStudentResult && (!byStudentResult.grades || byStudentResult.grades.length === 0) && (
                    <NoDataComponent message="No grades found for this student in the selected year and term." />
                )}
                {byStudentResult && byStudentResult.grades && byStudentResult.grades.length > 0 && (
                    <div>
                        <div className="mb-4 flex flex-col md:flex-row md:items-center md:gap-8 gap-2">
                            <div>
                                <span className="font-semibold">Student:</span> {byStudentResult.student?.first_name} {byStudentResult.student?.last_name} ({byStudentResult.student?.reg_no || byStudentResult.student?.student_no})
                            </div>
                            <div>
                                <span className="font-semibold">Overall Average:</span> {byStudentResult.overallAverage}
                            </div>
                            <div>
                                <span className="font-semibold">Overall Grade:</span> {byStudentResult.overallLetterGrade}
                            </div>
                            <button
                                onClick={handleGenerateReport}
                                disabled={isGeneratingReport}
                                className="px-4 py-2 rounded-md bg-green-600 text-white font-semibold shadow hover:bg-green-700 transition flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                                {isGeneratingReport ? "Generating..." : "Generate Report Card"}
                            </button>
                        </div>
                        {reportTask.error && (
                            <p className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-700">{reportTask.error}</p>
                        )}
                        {/* Only the table scrolls; its header stays in view */}
                        <div className="max-h-[60vh] overflow-auto overscroll-contain rounded-md border">
                            <table className="w-full text-left table-auto border-collapse">
                                <thead className="sticky top-0 z-10">
                                    <tr className="bg-gray-100">
                                        <th className="px-3 py-2 text-sm font-medium">Subject</th>
                                        <th className="px-3 py-2 text-sm font-medium">Assessment Type</th>
                                        <th className="px-3 py-2 text-sm font-medium">Score</th>
                                        <th className="px-3 py-2 text-sm font-medium">%age</th>
                                        <th className="px-3 py-2 text-sm font-medium">Grade</th>
                                        <th className="px-3 py-2 text-sm font-medium">Remarks</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {/* Same subject together (then paper, then date), so a subject's assessments follow each other */}
                                    {[...byStudentResult.grades].sort((a: any, b: any) =>
                                        String(a.assessment?.component?.subject?.name ?? '').localeCompare(String(b.assessment?.component?.subject?.name ?? '')) ||
                                        String(a.assessment?.component?.name ?? '').localeCompare(String(b.assessment?.component?.name ?? '')) ||
                                        (+new Date(a.assessment?.date ?? 0) - +new Date(b.assessment?.date ?? 0))
                                    ).map((g: any, i: number) => {
                                        return (
                                            <tr key={i} className="border-t">
                                                <td className="px-3 py-2 text-sm">{g.assessment?.component?.subject?.name} ({g.assessment?.component?.name || '-'})</td>
                                                <td className="px-3 py-2 text-sm">{getAssessmentTypeLabel(g.assessment?.type) || '-'}</td>
                                                <td className="px-3 py-2 text-sm">{g.score}</td>
                                                <td className="px-3 py-2 text-sm">{g.percentage}</td>
                                                <td className="px-3 py-2 text-sm">{g.letter_grade}</td>
                                                <td className="px-3 py-2 text-sm">{g.remarks ?? '-'}</td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
                {byStudentResult === null && !isLoading && !error && (
                    <NoDataComponent message="Select filters and submit to view student results." />
                )}
            </div>
        </Card>
    );
};

export default StudentResults;
