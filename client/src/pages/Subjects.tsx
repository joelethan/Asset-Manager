import { AppLayout } from "@/components/layout/AppLayout";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import CreateAssessmentTab from "./Subjects/CreateAssessmentTab";
import SubjectsListTab from "./Subjects/SubjectsListTab";
import { useSessionState } from "@/hooks/use-session-state";
import { useTask } from "@/lib/pending-tasks";
import { errorMessage } from "@/lib/chat-stream";
import { useStructure } from "@/context/StructureContext";
import { useCurrentRole, useTenant } from "@/context/TenantContext";
import { canManageSchoolSetup } from "@/lib/roles";
import { subjectsApi } from "@/lib/api";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import ViewAssessmentsTab from "./Subjects/ViewAssessmentsTab";

interface Subject {
  id: string;
  school_id: string;
  name: string;
  code: string;
  description?: string;
  is_active: boolean;
}

interface SubjectFormData {
  name: string;
  code: string;
  description: string;
  level: string; // Add this line
  components: AssessmentComponentFormData[];
}

interface AssessmentComponentFormData {
  name: string;
  code: string;
  type: string;
}


/** Marks are entered on Assessments & Grades (By Assessment) */
const TABS = ["subjects", "create", "create-assessment", "view-assessments"];

export default function Subjects() {
  const { selectedTenant } = useTenant();
  const schoolId = selectedTenant?.id as string;

  const {
    structure,
    fetchStructure,
    subjectOptions,
    setSubjectOptions,
  } = useStructure();

  const [fetchingSubjects, setFetchingSubjects] = useState(false);
  const [subjectsLoadError, setSubjectsLoadError] = useState<string | null>(null);
  const currentRole = useCurrentRole();
  // Teachers can look; only School Admins add or delete subjects
  const canManage = canManageSchoolSetup(currentRole);
  // Kept app-wide: leaving the page and coming back still shows the subject being created
  const createSubjectTask = useTask(`subjects:create:${schoolId}`);
  const isLoading = createSubjectTask.busy;
  // Remembered for this browser tab: coming back opens the tab you were on
  const [activeTab, setActiveTab] = useSessionState(`atom:subjects:tab:${schoolId}`, "subjects");

  const [subjectError, setSubjectError] = useState<string | null>(null);
  const [subjectErrorList, setSubjectErrorList] = useState<string[]>([]);

  const {
    register,
    handleSubmit,
    reset,
    control: subjectControl,
    watch,
    formState: { errors },
  } = useForm<SubjectFormData>({
    defaultValues: {
      name: "",
      code: "",
      description: "",
      level: "",
      components: [
        { name: "", code: "", type: "WRITTEN" }
      ],
    },
  });

  const { fields: componentFields, append: appendComponent, remove: removeComponent } = useFieldArray({
    control: subjectControl,
    name: "components",
  });

  useEffect(() => {
    if (schoolId && !structure) {
      fetchStructure(schoolId);
    }
  }, [schoolId, structure, fetchStructure]);

  const fetchSubjects = async () => {
    setFetchingSubjects(true);
    try {
      const response = await subjectsApi.list(schoolId);
      if (!response.ok) {
        setSubjectsLoadError(await errorMessage(response, "Couldn't load the subjects."));
        return;
      }
      const data = await response.json();
      setSubjectOptions(Array.isArray(data) ? data : data.data || []);
      setSubjectsLoadError(null);
    } catch {
      setSubjectsLoadError("Couldn't load the subjects. Check your connection and try again.");
    } finally {
      setFetchingSubjects(false);
    }
  };

  // Opening the page reloads the list in the background (whatever is cached stays on screen)
  useEffect(() => {
    if (schoolId) void fetchSubjects();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId]);

  const handleCreateSubject = (data: SubjectFormData) => createSubjectTask.run(async () => {
    setSubjectError(null);
    setSubjectErrorList([]);
    try {
      // Filter out empty components
      const componentsToCreate = data.components.filter(c => c.name.trim());

      if (componentsToCreate.length === 0) {
        setSubjectError("At least one assessment component is required");
        setSubjectErrorList(["Please add at least one assessment component"]);
        return;
      }

      const payload = {
        name: data.name,
        code: data.code,
        description: data.description,
        level: data.level,
        components: componentsToCreate.map(c => ({
          name: c.name,
          // Only a code that was given: one made from the name ("Paper 1", "Paper 2" -> "PAP") would clash
          ...(c.code?.trim() ? { code: c.code.trim() } : {}),
          type: c.type,
        })),
      };

      const response = await subjectsApi.create(schoolId, payload);
      if (!response.ok) {
        let errorMsg = "Failed to create subject";
        let errorList: string[] = [];
        try {
          const err = await response.json();
          if (err?.error?.errors && Array.isArray(err.error.errors)) {
            errorList = err.error.errors.map((e: any) => e.message || e).filter(Boolean);
          }
          if (err?.error?.message) {
            errorMsg = err.error.message;
          } else if (err?.message) {
            errorMsg = err.message;
          }
        } catch { }
        setSubjectError(errorMsg);
        setSubjectErrorList(errorList);
        return;
      }

      reset();
      await fetchSubjects();
      setActiveTab("subjects");
    } catch {
      setSubjectError("Couldn't reach the server. Check your connection and try again.");
    }
  });

  return (
    <AppLayout
      title="Subjects & Assessments"
      description="Manage school subjects and assessments"
      breadcrumbs={[{ label: "Subjects & Assessments" }]}
    >
      <Tabs value={TABS.includes(activeTab) ? activeTab : "subjects"} onValueChange={setActiveTab} className="w-full">
        <TabsList className="flex w-full justify-start overflow-x-auto overflow-y-hidden md:grid md:grid-cols-4 border-b">
          <TabsTrigger value="subjects">Subjects List</TabsTrigger>
          <TabsTrigger value="create">Create Subject</TabsTrigger>
          <TabsTrigger value="create-assessment">Create Assessment</TabsTrigger>
          <TabsTrigger value="view-assessments">View Assessments</TabsTrigger>
        </TabsList>

        {/* Subjects List Tab */}
        <TabsContent value="subjects" className="space-y-4">
          <SubjectsListTab
            schoolId={schoolId}
            subjects={subjectOptions}
            fetching={fetchingSubjects}
            loadError={subjectsLoadError}
            canManage={canManage}
            onRefresh={fetchSubjects}
            onCreate={() => setActiveTab("create")}
          />
        </TabsContent>

        {/* Create Subject Tab */}
        <TabsContent value="create" className="space-y-4">
          <Card className="border-slate-200">
            <CardHeader>
              {/* <CardTitle>Create New Subject</CardTitle> */}
              {/* <CardDescription>Add a new subject with assessment components</CardDescription> */}
            </CardHeader>
            <CardContent>
              {(subjectError || subjectErrorList.length > 0) && (
                <Alert variant="destructive" className="mb-4">
                  <AlertDescription>
                    {subjectError && <div>{subjectError}</div>}
                    {subjectErrorList.length > 0 && (
                      <ul className="list-disc pl-5 space-y-1">
                        {subjectErrorList.map((err, i) => <li key={i}>{err}</li>)}
                      </ul>
                    )}
                  </AlertDescription>
                </Alert>
              )}
              <form onSubmit={handleSubmit(handleCreateSubject)} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* LEFT COLUMN: Subject Fields */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-gray-700">Subject Details</h3>

                    {selectedTenant?.institutionType === "SECONDARY_SCHOOL" && (
                      <div className="space-y-2">
                        <Label htmlFor="level">Level *</Label>
                        <Controller
                          name="level"
                          control={subjectControl}
                          rules={{ required: "Level is required" }}
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                              <SelectTrigger id="level">
                                <SelectValue placeholder="Select level" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="O-Level">O-Level</SelectItem>
                                <SelectItem value="A-Level">A-Level</SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                        />
                        {errors.level && (
                          <p className="text-sm text-red-600">{errors.level.message}</p>
                        )}
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label htmlFor="name">Subject Name *</Label>
                      <Input
                        id="name"
                        placeholder="Mathematics"
                        {...register("name", {
                          required: "Subject name is required",
                          minLength: { value: 2, message: "Name must be at least 2 characters" }
                        })}
                      />
                      {errors?.name &&
                        <p className="text-sm text-red-600">{errors.name.message}</p>}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="code">Subject Code *</Label>
                      <Input
                        id="code"
                        placeholder="MATH"
                        {...register("code", {
                          required: "Subject code is required",
                          minLength: { value: 2, message: "Code must be at least 2 characters" }
                        })}
                      />
                      {errors?.code &&
                        <p className="text-sm text-red-600">{errors.code.message}</p>}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="description">Description</Label>
                      <Input
                        id="description"
                        placeholder="Optional description of the subject"
                        {...register("description")}
                      />
                    </div>
                  </div>

                  {/* RIGHT COLUMN: Assessment Components */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-gray-700">Assessment Components *</h3>

                    <div className="space-y-3 max-h-96 overflow-y-auto border border-slate-200 rounded-md p-3">
                      {componentFields.length === 0 ? (
                        <p className="text-sm text-gray-500 italic">No components added. Add at least one.</p>
                      ) : (
                        componentFields.map((field, index) => (
                          <div key={field.id} className="space-y-2 p-3 bg-slate-50 rounded-md border border-slate-100">
                            <div className="flex justify-between items-start mb-2">
                              <span className="text-xs font-medium text-gray-600">Component {index + 1}</span>
                              {componentFields.length > 1 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => removeComponent(index)}
                                  className="h-6 w-6 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              )}
                            </div>

                            <div>
                              <Label htmlFor={`comp-name-${index}`} className="text-xs">Name *</Label>
                              <Input
                                id={`comp-name-${index}`}
                                placeholder="e.g., Paper 1"
                                size="sm"
                                {...register(`components.${index}.name`, {
                                  required: "Component name is required",
                                })}
                                className="text-sm"
                              />
                              {errors?.components?.[index]?.name &&
                                <p className="text-xs text-red-600">{errors.components[index]?.name?.message}</p>}
                            </div>

                            <div>
                              <Label htmlFor={`comp-code-${index}`} className="text-xs">Code</Label>
                              <Input
                                id={`comp-code-${index}`}
                                placeholder="e.g., P1 (auto-generated if empty)"
                                size="sm"
                                {...register(`components.${index}.code`)}
                                className="text-sm"
                              />
                            </div>

                            {/* <div className="grid grid-cols-2 gap-2"> */}
                              <div>
                                <Label htmlFor={`comp-type-${index}`} className="text-xs">Type *</Label>
                                <Controller
                                  name={`components.${index}.type`}
                                  control={subjectControl}
                                  rules={{ required: "Type is required" }}
                                  render={({ field }) => (
                                    <Select value={field.value} onValueChange={field.onChange}>
                                      <SelectTrigger className="h-9 text-sm">
                                        <SelectValue placeholder="Select type" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="WRITTEN">Written</SelectItem>
                                        <SelectItem value="PRACTICAL">Practical</SelectItem>
                                        <SelectItem value="ORAL">Oral</SelectItem>
                                        <SelectItem value="COURSEWORK">Coursework</SelectItem>
                                        <SelectItem value="PROJECT">Project</SelectItem>
                                        <SelectItem value="PERFORMANCE">Performance</SelectItem>
                                      </SelectContent>
                                    </Select>
                                  )}
                                />
                                {typeof errors.components?.[index]?.type === "object" && "message" in (errors.components[index]?.type ?? {}) && (
                                  <p className="text-xs text-red-600">{(errors.components[index]?.type as any)?.message}</p>
                                )}
                              </div>


                            </div>
                          // </div>
                        ))
                      )}
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={watch("level")?.toLowerCase() !== "a-level"}
                      size="sm"
                      onClick={() => appendComponent({
                        name: "",
                        code: "",
                        type: "WRITTEN",
                      })}
                      className="w-full"
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Add Component
                    </Button>
                  </div>
                </div>

                {/* Submit Button */}
                <div className="flex gap-2 pt-4 border-t">
                  <Button type="submit" disabled={isLoading} className="flex-1">
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        <Plus className="mr-2 h-4 w-4" />
                        Create Subject
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="view-assessments" className="space-y-4">
          {/* Fits the visible page (header, title and tabs take ~16rem) so the page itself doesn't scroll */}
          <Card className="border-slate-200 flex flex-col lg:h-[calc(100vh-16rem)] lg:min-h-[420px]">
            <CardHeader className="pb-0">
              {/* <CardTitle>View Assessments</CardTitle> */}
            </CardHeader>
            <CardContent className="space-y-4 lg:flex-1 lg:min-h-0">
              <ViewAssessmentsTab />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Create Assessment Tab */}
        <TabsContent value="create-assessment" className="space-y-4">
          <CreateAssessmentTab schoolId={schoolId} />
        </TabsContent>
      </Tabs>

    </AppLayout>
  );
}
