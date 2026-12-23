import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Loader2, Plus } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useStructure } from "@/context/StructureContext";
import { useDefaultYearTerm, useSchoolYears } from "@/hooks/use-school-years";
import { useSessionState } from "@/hooks/use-session-state";
import { isActiveYear } from "@/lib/academic-years";
import { assessmentsApi } from "@/lib/api";
import { ClassMultiSelect } from "./ClassMultiSelect";
import { useTask } from "@/lib/pending-tasks";

interface AssessmentFormData {
  yearId: string;
  termId: string;
  subjectId: string;
  componentId: string;
  /** One class, or streams of the same class: one assessment each */
  classroomDefinitionIds: string[];
  level: string;
  name: string;
  type: string;
  maxScore: string;
  weight: string;
  date: string;
}

/** The components (papers) of a subject. */
export function getSubjectComponents(subjectOptions: any[], subjectId: string) {
  const subject = subjectOptions.find((s: any) => s.id === subjectId);
  return subject?.components || [];
}

/** Set up an assessment (a paper's test for a term) for one class, or for streams of one class. */
export default function CreateAssessmentTab({ schoolId }: { schoolId: string }) {
  const { subjectOptions, definitionsOptions, fetchStructure } = useStructure();
  // Kept app-wide: leaving the page and coming back still shows it saving (and any error)
  const saveTask = useTask(`subjects:create-assessment:${schoolId}`);
  const saving = saveTask.busy;
  const error = saveTask.error;
  const [errorList, setErrorList] = useState<string[]>([]);
  const [success, setSuccess] = useState<string | null>(null);
  // The level is remembered for this browser tab (most people set up one level at a time)
  const [savedLevel, setSavedLevel] = useSessionState(`atom:create-assessment:level:${schoolId}`, "");

  const {
    register: registerAssessment,
    handleSubmit: handleAssessmentSubmit,
    reset: resetAssessment,
    formState: { errors: assessmentErrors },
    control: controlAssessment,
    getValues: getAssessmentValues,
    setValue: setAssessmentValue,
    watch: watchAssessment,
  } = useForm<AssessmentFormData>({
    defaultValues: {
      yearId: "",
      termId: "",
      subjectId: "",
      componentId: "",
      classroomDefinitionIds: [],
      level: savedLevel,
      name: "Exams",
      type: "END_OF_TERM",
      maxScore: "100",
      weight: "0.4",
      date: new Date().toISOString().split("T")[0],
    },
  });

  // Start on the current year and term
  const schoolYears = useSchoolYears(schoolId);
  const newAssessmentYear = watchAssessment("yearId");
  useDefaultYearTerm(
    schoolYears,
    newAssessmentYear,
    (v) => { setAssessmentValue("yearId", v); setAssessmentValue("termId", ""); },
    watchAssessment("termId"),
    (v) => setAssessmentValue("termId", v),
  );

  const selectedLevel = useWatch({ control: controlAssessment, name: "level" })?.toLowerCase();
  const watchedSubjectId = useWatch({ control: controlAssessment, name: "subjectId" });
  const filteredSubjectOptions = selectedLevel
    ? subjectOptions.filter((s: any) => (s.level || "").toLowerCase() === selectedLevel)
    : subjectOptions;
  const filteredDefinitionsOptions = selectedLevel
    ? definitionsOptions.filter((c: any) => (c.level || "").toLowerCase() === selectedLevel)
    : definitionsOptions;

  const handleCreateAssessment = (data: AssessmentFormData) => saveTask.run(async () => {
    setSuccess(null);
    setErrorList([]);
    setSavedLevel(data.level);
    try {
      const res = await assessmentsApi.create(schoolId, {
        yearId: data.yearId,
        termTemplateItemId: data.termId,
        classroomDefinitionIds: data.classroomDefinitionIds,
        componentId: data.componentId,
        name: data.name,
        type: data.type,
        weight: parseFloat(data.weight),
        maxScore: parseFloat(data.maxScore),
        // Date-only input: store 09:00 UTC that day
        date: new Date(`${data.date}T09:00:00Z`).toISOString(),
      });
      if (!res.ok) {
        let msg = "Couldn't create the assessment. Please try again.";
        let list: string[] = [];
        try {
          const err = await res.json();
          if (Array.isArray(err?.error?.errors)) list = err.error.errors.map((e: any) => e.message || e).filter(Boolean);
          const m = err?.error?.message ?? err?.message;
          if (Array.isArray(m)) list = [...list, ...m];
          else if (m) msg = m;
        } catch { /* not JSON */ }
        setErrorList(list);
        return msg;
      }
      const created = await res.json().catch(() => null);
      const count = Array.isArray(created) ? created.length : 1;
      await fetchStructure(schoolId);
      // Keep year, term, level and subject for the next one; clear the paper and classes
      resetAssessment({ ...getAssessmentValues(), componentId: "", classroomDefinitionIds: [] });
      setSuccess(count > 1 ? `${count} assessments created, one per stream.` : "Assessment created.");
    } catch {
      return "Couldn't reach the server. Check your connection and try again.";
    }
  });

  const assessmentError = error;
  const assessmentErrorList = errorList;
  const assessmentSuccess = success;
  const isAssessmentLoading = saving;

  return (
        <Card className="border-slate-200">
          <CardHeader>
            {/* <CardTitle>Create New Assessment</CardTitle> */}
          </CardHeader>

          <CardContent>
            {(assessmentError || assessmentErrorList.length > 0) && (
              <Alert variant="destructive" className="mb-4">
                <AlertDescription>
                  {assessmentError && <div>{assessmentError}</div>}
                  {assessmentErrorList.length > 0 && (
                    <ul className="list-disc pl-5 space-y-1">
                      {assessmentErrorList.map((err, i) => <li key={i}>{err}</li>)}
                    </ul>
                  )}
                </AlertDescription>
              </Alert>
            )}
            {assessmentSuccess && (
              <p className="mb-4 rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{assessmentSuccess}</p>
            )}
            <form onSubmit={handleAssessmentSubmit(handleCreateAssessment)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
                <div className="space-y-2 w-full">
                  <Label htmlFor="view-assess-year">Academic Year *</Label>
                  <Controller
                    name="yearId"
                    control={controlAssessment}
                    rules={{ required: "Select academic year" }}
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger loading={schoolYears.isLoading} className="w-full">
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
                  {assessmentErrors.yearId &&
                    <p className="text-sm text-red-500">{assessmentErrors.yearId.message}</p>}
                </div>

                <div className="space-y-2 w-full">
                  <Label htmlFor="view-assess-year">Term *</Label>
                  <Controller
                    name="termId"
                    control={controlAssessment}
                    rules={{ required: "Select term" }}
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger loading={schoolYears.isLoading} className="w-full">
                          <SelectValue placeholder="Select term" />
                        </SelectTrigger>
                        <SelectContent>
                          {schoolYears.termsFor(newAssessmentYear).length > 0 ? (
                            schoolYears.termsFor(newAssessmentYear).map(term => (
                              <SelectItem key={term.id} value={term.id}>{term.name}</SelectItem>
                            ))
                          ) : (
                            <div className="px-4 py-2 text-sm text-gray-500">No terms available</div>
                          )}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {assessmentErrors.termId &&
                    <p className="text-sm text-red-500">{assessmentErrors.termId.message}</p>}
                </div>

                <div className="space-y-2 w-full">
                  <Label htmlFor="level">Level *</Label>
                  <Controller
                    name="level"
                    control={controlAssessment}
                    rules={{ required: "Select level" }}
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id="level" className="w-full">
                          <SelectValue placeholder="Select level" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="O-Level">O-Level</SelectItem>
                          <SelectItem value="A-Level">A-Level</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {assessmentErrors.level &&
                    <p className="text-sm text-red-500">{assessmentErrors.level.message}</p>}
                </div>

                <div className="space-y-2 w-full">
                  <Label htmlFor="assess-subject">Subject *</Label>
                  <Controller
                    name="subjectId"
                    control={controlAssessment}
                    rules={{ required: "Subject is required" }}
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger loading={schoolYears.isLoading} className="w-full">
                          <SelectValue placeholder="Select a subject..." />
                        </SelectTrigger>
                        <SelectContent>
                          {filteredSubjectOptions.length > 0 ? (
                            filteredSubjectOptions.map(subject => (
                              <SelectItem key={subject.id} value={subject.id}>{subject.name}</SelectItem>
                            ))
                          ) : (
                            <div className="px-4 py-2 text-sm text-gray-500">No subjects available</div>
                          )}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {assessmentErrors.subjectId &&
                    <p className="text-sm text-red-600">{assessmentErrors.subjectId.message}</p>}
                </div>

                <div className="space-y-2 w-full">
                  <Label htmlFor="assess-component">Component *</Label>
                  <Controller
                    name="componentId"
                    control={controlAssessment}
                    rules={{ required: "Component is required" }}
                    render={({ field }) => {
                      const components = getSubjectComponents(filteredSubjectOptions, watchedSubjectId);
                      return (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                          disabled={components.length === 0}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Select a component..." />
                          </SelectTrigger>
                          <SelectContent>
                            {components.length > 0 ? (
                              components.map((comp: any) => (
                                <SelectItem
                                  key={comp.id || comp.code || comp.name}
                                  value={comp.id || comp.code || comp.name}
                                >
                                  {comp.name} {comp.code ? `(${comp.code})` : ""}
                                </SelectItem>
                              ))
                            ) : (
                              <div className="px-4 py-2 text-sm text-gray-500">No components available</div>
                            )}
                          </SelectContent>
                        </Select>
                      );
                    }}
                  />
                  {assessmentErrors.componentId &&
                    <p className="text-sm text-red-600">{assessmentErrors.componentId.message}</p>}
                </div>

                <div className="space-y-2 w-full">
                  <Label htmlFor="assess-classroom">Classes *</Label>
                  <Controller
                    name="classroomDefinitionIds"
                    control={controlAssessment}
                    rules={{ validate: (v) => (v?.length ? true : "Choose at least one class") }}
                    render={({ field }) => (
                      <ClassMultiSelect
                        id="assess-classroom"
                        classes={filteredDefinitionsOptions}
                        value={field.value ?? []}
                        onChange={field.onChange}
                      />
                    )}
                  />
                  {assessmentErrors.classroomDefinitionIds &&
                    <p className="text-sm text-red-600">{assessmentErrors.classroomDefinitionIds.message}</p>}
                </div>
              </div>

              {/* <div className="grid grid-cols-1 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="assess-name">Assessment Name *</Label>
                  <Input
                    id="assess-name"
                    placeholder="Midterm Exam"
                    {...registerAssessment("name", { required: "Assessment name is required", minLength: { value: 2, message: "Name must be at least 2 characters" } })}
                  />
                  {assessmentErrors?.name &&
                    <p className="text-sm text-red-600">{assessmentErrors.name.message}</p>}
                </div>
              </div> */}

              <div className="grid grid-cols-1 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="assess-type">Type *</Label>
                  <Controller
                    name="type"
                    control={controlAssessment}
                    rules={{ required: "Type is required" }}
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select a type..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="CAT">CONTINUOUS ASSESSMENT</SelectItem>
                          <SelectItem value="MIDTERM">MID TERM</SelectItem>
                          <SelectItem value="END_OF_TERM">END OF TERM</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {assessmentErrors.type &&
                    <p className="text-sm text-red-600">{assessmentErrors.type.message}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="assess-weight">Weight *</Label>
                  <Input
                    id="assess-weight"
                    type="number"
                    step="0.1"
                    placeholder="0.4"
                    {...registerAssessment("weight", {
                      required: "Weight is required",
                      min: { value: 0, message: "Must be 0 or more" },
                      max: { value: 1, message: "Must be 1 or less" },
                      validate: value => !isNaN(Number(value)) || "Must be a number"
                    })}
                  />
                  {assessmentErrors?.weight &&
                    <p className="text-sm text-red-600">{assessmentErrors.weight.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="assess-maxScore">Max Score *</Label>
                  <Input
                    id="assess-maxScore"
                    type="number"
                    step="0.1"
                    placeholder="100"
                    {...registerAssessment("maxScore", {
                      required: "Max score is required",
                      min: { value: 0, message: "Must be 0 or more" },
                      validate: value => !isNaN(Number(value)) || "Must be a number"
                    })}
                  />
                  {assessmentErrors?.maxScore &&
                    <p className="text-sm text-red-600">{assessmentErrors.maxScore.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="assess-date">Assessment Date *</Label>
                  <Input
                    id="assess-date"
                    type="date"
                    {...registerAssessment("date", { required: "Assessment date is required" })}
                  />
                  {assessmentErrors?.date &&
                    <p className="text-sm text-red-600">{assessmentErrors.date.message}</p>}
                </div>
              </div>

              <Button type="submit" disabled={isAssessmentLoading} className="w-full">
                {isAssessmentLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  <>
                    <Plus className="mr-2 h-4 w-4" />
                    Create Assessment
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
  );
}
