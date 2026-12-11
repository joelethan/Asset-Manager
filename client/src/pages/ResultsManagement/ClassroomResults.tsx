import { useDefaultYearTerm, useSchoolYears } from "@/hooks/use-school-years";
import { isActiveYear } from "@/lib/academic-years";
import SubmitButton from "@/components/common/SubmitButton";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useStructure } from "@/context/StructureContext";
import { useTenant } from "@/context/TenantContext";
import { gradesApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { AlertCircle, ClipboardList, Search, Users } from "lucide-react";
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
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Same year list as every other page; start on the current year and term.
    const schoolYears = useSchoolYears(selectedTenant?.id);
    useDefaultYearTerm(
        schoolYears,
        byDefinitionSelects?.yearId,
        (v) => setByDefinitionSelects((prev: any) => ({ ...prev, yearId: v, termId: "" })),
        byDefinitionSelects?.termId,
        (v) => setByDefinitionSelects((prev: any) => ({ ...prev, termId: v })),
    );
    if (!selectedTenant) return null;

    const schoolId = selectedTenant.id;
    // Names for the selected class, year and term (for the messages below)
    const names = {
        className: (structure?.definitionsOptions as any[] | undefined)?.find((d) => String(d.id) === byDefinitionSelects?.definitionId)?.name ?? "this class",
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

    const onSubmit = async (data: any) => {
        setIsLoading(true);
        setByDefinitionResult(null);
        setError(null);
        setByDefinitionSelects((prev: any) => ({ ...prev, ...data }));
        try {
            // Replace with correct API call for classroom results
            const response = await gradesApi.resultsByClassroom(
                schoolId,
                data.yearId,
                data.termId,
                data.definitionId
            );
            if (!response.ok) {
                setError(await errorMessage(response, "Couldn't load the results. Please try again."));
                setByDefinitionResult({});
                return;
            }
            const results = await response.json();
            setByDefinitionResult(results);
        } catch (error) {
            console.error("Failed to fetch classroom results:", error);
            setError("Couldn't load the results. Check your connection and try again.");
            setByDefinitionResult({});
        } finally {
            setIsLoading(false);
        }
    };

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
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select classroom" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {structure?.definitionsOptions && structure.definitionsOptions.length > 0 ? (
                                            structure.definitionsOptions.map(term => (
                                                <SelectItem key={term.id} value={term.id}>{term.name}</SelectItem>
                                            ))
                                        ) : (
                                            <div className="px-4 py-2 text-sm text-gray-500">No terms available</div>
                                        )}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.definitionId && <p className="text-sm text-red-500">{errors.definitionId.message as string}</p>}
                    </div>
                    <SubmitButton text="Load" loading={isLoading} />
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
                        <div className="overflow-x-auto">
                            <table className="w-full text-left table-auto border-collapse">
                                <thead>
                                    <tr className="bg-gray-100">
                                        <th className="px-3 py-2 text-sm font-medium">Student</th>
                                        <th className="px-3 py-2 text-sm font-medium">Reg No</th>
                                        {byDefinitionResult.assessments.map((assessment: any) => (
                                            <th key={assessment.id} className="px-3 py-2 text-sm font-medium">
                                                {`${assessment?.component?.subject?.name}: ${assessment?.component?.name}` || "-"} <span className="font-normal">({assessment.name})</span>
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {byDefinitionResult.results.map((result: any) => (
                                        <tr key={result.student.id} className="border-t">
                                            <td className="px-3 py-2 text-sm font-medium">
                                                {result.student.first_name} {result.student.last_name}
                                            </td>
                                            <td className="px-3 py-2 text-sm">{result.student.reg_no || result.student.student_no || result.student.id}</td>
                                            {byDefinitionResult.assessments.map((assessment: any) => {
                                                // Find grade for this student and assessment
                                                const grade = result.grades?.find((g: any) => g.assessment?.id === assessment.id);
                                                return (
                                                    <td key={assessment.id} className="px-3 py-2 text-sm">
                                                        {grade ? (
                                                            <div>
                                                                <div>Score: {grade.score}</div>
                                                                <div>%: {grade.percentage}</div>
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
