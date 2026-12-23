import { useCurrentRole } from "@/context/TenantContext";
import { useProfile } from "@/context/ProfileContext";
import { canManageSchoolSetup } from "@/lib/roles";
import { AppLayout } from "@/components/layout/AppLayout";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useStructure } from "@/context/StructureContext";
import { useTenant } from "@/context/TenantContext";
import { useSchoolYears } from "@/hooks/use-school-years";
import { useEnrollStudent } from "@/hooks/use-enrollments";
import { useStudents } from "@/hooks/use-students";
import { useToast } from "@/hooks/use-toast";
import { classroomDefinitionsApi, usersApi } from "@/lib/api";
import { AlertCircle, CheckCircle2, Edit2, Loader2, Plus, RefreshCw, Trash2, UserCheck } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { classesWithStreams, enrollableClasses } from "@/lib/streams";
import { errorMessage } from "@/lib/chat-stream";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useForm, Controller } from "react-hook-form";

interface ClassroomDefinition {
  id: string;
  school_id: string;
  name: string;
  level: string;
  ordinal?: number;
  /** Streams: the class this stream belongs to, and the stream's own name ("East") */
  parent_id?: string | null;
  stream_name?: string | null;
  is_archived?: boolean;
  /** The teacher who manages the class */
  class_teacher?: { id: string; first_name: string; last_name: string } | null;
}

interface AcademicYear {
  id: string;
  name: string;
  status: string;
}

interface EnrollmentData {
  studentId: string;
  definitionId: string;
  startDate: string;
}

interface FormState {
  isOpen: boolean;
  isLoading: boolean;
  editingId: string | null;
}

export default function Classes() {
  const currentRole = useCurrentRole();
  // Teachers and bursars can view classes but not create, edit or delete them
  const canManage = canManageSchoolSetup(currentRole);
  const { toast } = useToast();
  const { selectedTenant } = useTenant();
  const schoolId = selectedTenant?.id as string;

  // Classroom Definition states
  const { classrooms, setClassrooms, setClassroomsRes, structureSchoolId, fetchStructure } = useStructure();

  // Form states
  const [classroomForm, setClassroomForm] = useState<FormState>({
    isOpen: false,
    isLoading: false,
    editingId: null,
  });
  const [classroomServerError, setClassroomServerError] = useState<string>("");
  const [classroomServerErrorList, setClassroomServerErrorList] = useState<string[]>([]);
  // Form (react-hook-form)
  const { register, handleSubmit, reset, control, formState: { errors, isValid } } = useForm({
    defaultValues: { name: "", level: "", ordinal: 1 },
    mode: "onChange",
  });

  // Enrollment state
  const [enrollmentForm, setEnrollmentForm] = useState<EnrollmentData>({
    studentId: "",
    definitionId: "",
    startDate: new Date().toISOString().split("T")[0],
  });

  const [selectedStudentForEnrollment, setSelectedStudentForEnrollment] = useState<string>("");
  const [enrollmentFormState, setEnrollmentFormState] = useState<FormState>({
    isOpen: false,
    isLoading: false,
    editingId: null,
  });

  const [isLoadingData, setIsLoadingData] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Student and enrollment hooks
  const { data: studentsData, isLoading: studentsLoading } = useStudents(schoolId);
  const enrollStudent = useEnrollStudent();

  // Enrol into the school's current year (same rule as every other page)
  const { currentYearId, currentYear, currentTermFor } = useSchoolYears(schoolId);
  const yearId = currentYearId || null;

  // Default start date: during the year, the current term's start (so the student counts in that
  // term's marks, report cards and fees); otherwise the year's first day.
  const defaultStartDate = useMemo(() => {
    const today = new Date().toISOString().split("T")[0];
    if (!currentYear?.start_date || !currentYear?.end_date) return today;
    const now = Date.now();
    const day = (d: string | Date) => new Date(d).toISOString().split("T")[0];
    if (now < +new Date(currentYear.start_date) || now > +new Date(currentYear.end_date)) return day(currentYear.start_date);
    const term = currentTermFor(currentYear.id);
    return term?.start_date ? day(term.start_date) : today;
  }, [currentYear, currentTermFor]);
  const startDateTouched = useRef(false);
  useEffect(() => {
    if (!startDateTouched.current) setEnrollmentForm((f) => ({ ...f, startDate: defaultStartDate }));
  }, [defaultStartDate]);

  const students = Array.isArray(studentsData) ? studentsData : studentsData?.data ?? [];

  // When classroom definitions load, default to the first available classroom for enrollments
  useEffect(() => {
    if (classrooms.length > 0 && !enrollmentForm.definitionId) {
      setEnrollmentForm((f: any) => ({ ...f, definitionId: classrooms[0].id }));
    }
  }, [classrooms]);

  // Load data on mount and when tenant changes
  useEffect(() => {
    if (schoolId) {
      loadData();
    }
  }, [schoolId]);

  // Load academic years when selected year changes
  const loadData = async () => {
    try {
      setIsLoadingData(true);
      setError(null);

      // Load classroom definitions
      const res = await classroomDefinitionsApi.list(schoolId);
      setClassroomsRes(res); // Save the raw response in context
      if (!res.ok) throw new Error("Failed to load classrooms");
      const classroomsData = await res.json();
      setClassrooms(Array.isArray(classroomsData) ? classroomsData : []);
      // Class pickers elsewhere (Students, Results, Promotions) use the shared school structure: reload it so
      // new or renamed classes and streams show there straight away
      if (structureSchoolId === schoolId) fetchStructure(schoolId);
    } catch (err) {
      const message = err instanceof Error ? err.message : "An error occurred";
      setError(message);
      toast({
        title: "Error loading data",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsLoadingData(false);
    }
  };

  // Classroom Definition handlers
  const handleAddClassroom = () => {
    reset({ name: "", level: "", ordinal: 1 });
    setClassroomForm({ isOpen: true, isLoading: false, editingId: null });
  };

  const handleEditClassroom = (classroom: ClassroomDefinition) => {
    reset({ name: classroom.name, level: classroom.level, ordinal: classroom.ordinal ?? 1 });
    setClassroomForm({ isOpen: true, isLoading: false, editingId: classroom.id });
  };

  const handleSaveClassroom = async (data: any) => {
    setError(null);
    setClassroomServerError("");
    setClassroomServerErrorList([]);
    setClassroomForm((prev: any) => ({ ...prev, isLoading: true }));
    try {
      const method = classroomForm.editingId ? "update" : "create";
      let res;
      if (classroomForm.editingId) {
        res = await classroomDefinitionsApi.update(schoolId, classroomForm.editingId, data);
      } else {
        res = await classroomDefinitionsApi.create(schoolId, data);
      }
      if (!res.ok) {
        let msg = `Failed to ${method} classroom`;
        let errorList: string[] = [];
        try {
          const err = await res.json();
          if (err?.error?.errors && Array.isArray(err.error.errors)) {
            msg = err?.error?.message || msg;
            errorList = err.error.errors.map((e: any) => e.message);
          } else if (err?.error?.message) {
            msg = err.error.message;
          } else if (err?.message) {
            msg = err.message;
          }
        } catch { }
        setClassroomServerError(msg);
        setClassroomServerErrorList(errorList);
        setError(msg);
        toast({ title: "Error", description: errorList.length > 0 ? errorList[0] : msg, variant: "destructive" });
        return;
      }
      toast({ title: "Success", description: `Classroom ${method === "create" ? "created" : "updated"} successfully` });
      reset({ name: "", level: "", ordinal: 1 });
      setClassroomForm({ isOpen: false, isLoading: false, editingId: null });
      loadData();
    } catch (err) {
      const message = err instanceof Error ? err.message : "An error occurred";
      setClassroomServerError(message);
      setError(message);
      toast({ title: "Error", description: message, variant: "destructive" });
    } finally {
      setClassroomForm((prev: any) => ({ ...prev, isLoading: false }));
    }
  };

  // Streams (when the school uses them): add a stream to a class, or rename one
  const usesStreams = !!selectedTenant?.usesStreams;
  const [streamDialog, setStreamDialog] = useState<
    { mode: "add"; cls: ClassroomDefinition } | { mode: "rename"; stream: ClassroomDefinition; parentName: string } | null
  >(null);
  const [streamName, setStreamName] = useState("");
  const [savingStream, setSavingStream] = useState(false);
  /** Why some streams couldn't be added/renamed, shown in the dialog */
  const [streamError, setStreamError] = useState<string | null>(null);
  /** "East, West, North" -> ["East", "West", "North"] (adding several at once) */
  const streamNames = (raw: string) =>
    Array.from(new Set(raw.split(/[,\n]/).map((n) => n.trim().replace(/\s+/g, " ")).filter(Boolean)));
  /** Adding: what's typed but not yet a tag (a comma or Enter makes it one) */
  const [streamDraft, setStreamDraft] = useState("");
  /** Adding: the tags plus anything still typed */
  const pendingStreams = () => streamNames(`${streamName},${streamDraft}`);
  const commitDraft = (raw: string) => {
    const names = streamNames(`${streamName},${raw}`);
    setStreamName(names.join(", "));
    setStreamDraft("");
  };
  const removeStreamTag = (name: string) => setStreamName(streamNames(streamName).filter((n) => n !== name).join(", "));
  const openAddStream = (cls: ClassroomDefinition) => {
    setStreamName("");
    setStreamDraft("");
    setStreamError(null);
    setStreamDialog({ mode: "add", cls });
  };
  const openRenameStream = (stream: ClassroomDefinition) => {
    setStreamName(stream.stream_name ?? "");
    setStreamError(null);
    const parentName = classrooms.find((c: ClassroomDefinition) => c.id === stream.parent_id)?.name ?? "";
    setStreamDialog({ mode: "rename", stream, parentName });
  };
  const saveStream = async () => {
    if (!streamDialog || (streamDialog.mode === "rename" ? !streamName.trim() : !pendingStreams().length)) return;
    setSavingStream(true);
    setStreamError(null);
    try {
      if (streamDialog.mode === "rename") {
        const res = await classroomDefinitionsApi.renameStream(streamDialog.stream.id, streamName.trim());
        if (!res.ok) {
          setStreamError(await errorMessage(res, "Couldn't rename the stream. Please try again."));
          return;
        }
        toast({ title: "Stream renamed" });
        setStreamDialog(null);
        loadData();
        return;
      }
      // Add one or several (comma-separated), one after another; keep going past a failure
      const names = pendingStreams();
      setStreamName(names.join(", "));
      setStreamDraft("");
      const failed: { name: string; why: string }[] = [];
      for (const name of names) {
        const res = await classroomDefinitionsApi.addStream(streamDialog.cls.id, name);
        if (!res.ok) failed.push({ name, why: await errorMessage(res, "Couldn't add it.") });
      }
      const added = names.length - failed.length;
      if (added > 0) loadData();
      if (failed.length) {
        // Leave only the ones that failed in the box, so they can be fixed and tried again
        setStreamName(failed.map((f) => f.name).join(", "));
        setStreamError(
          `${added ? `Added ${added}. ` : ""}${failed.map((f) => `${f.name}: ${f.why}`).join(" ")}`,
        );
        return;
      }
      toast({ title: added === 1 ? "Stream added" : `${added} streams added` });
      setStreamDialog(null);
    } finally {
      setSavingStream(false);
    }
  };
  const streamPrefix =
    streamDialog?.mode === "add" ? streamDialog.cls.name : streamDialog?.mode === "rename" ? streamDialog.parentName : "";

  // Delete confirmation (a class, or a stream of a class)
  const [deleting, setDeleting] = useState<ClassroomDefinition | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // Class Teacher: pick from the school's teachers and School Admins
  const [teacherFor, setTeacherFor] = useState<ClassroomDefinition | null>(null);
  const [teacherId, setTeacherId] = useState<string>("");
  const [teacherSaving, setTeacherSaving] = useState(false);
  const [teacherError, setTeacherError] = useState<string | null>(null);
  const staff = useQuery({
    queryKey: ["class-teacher-options", schoolId],
    enabled: !!teacherFor && !!schoolId,
    staleTime: 0,
    queryFn: async (): Promise<{ id: string; first_name: string; last_name: string; role: string; is_active: boolean }[]> => {
      const res = await usersApi.list();
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't load the teachers."));
      const body = await res.json();
      const list = Array.isArray(body) ? body : (body?.data ?? []);
      return list
        .filter((u: any) => (u.role === "TEACHER" || u.role === "SCHOOL_ADMIN") && u.is_active !== false)
        .sort((a: any, b: any) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`));
    },
  });
  const openTeacher = (cls: ClassroomDefinition) => {
    setTeacherFor(cls);
    setTeacherId(cls.class_teacher?.id ?? "");
    setTeacherError(null);
  };
  const saveTeacher = async (id: string | null) => {
    if (!teacherFor) return;
    setTeacherSaving(true);
    setTeacherError(null);
    try {
      const res = await classroomDefinitionsApi.setClassTeacher(teacherFor.id, id);
      if (!res.ok) {
        setTeacherError(await errorMessage(res, "Couldn't save the class teacher. Please try again."));
        return;
      }
      setTeacherFor(null);
      loadData();
    } catch {
      setTeacherError("Couldn't reach Atom. Check your connection and try again.");
    } finally {
      setTeacherSaving(false);
    }
  };
  const teacherLabel = (cls: ClassroomDefinition) =>
    cls.class_teacher ? `${cls.class_teacher.first_name} ${cls.class_teacher.last_name}` : null;

  const handleDeleteClassroom = (id: string) => {
    const target = classrooms.find((c: ClassroomDefinition) => c.id === id);
    if (target) {
      setDeleteError(null);
      setDeleting(target);
    }
  };
  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const res = await classroomDefinitionsApi.delete(schoolId, deleting.id);
      if (!res.ok) throw new Error(await errorMessage(res, deleting.parent_id ? "Couldn't remove this stream. Please try again." : "Couldn't delete this class. Please try again."));

      toast({
        title: deleting.parent_id ? "Stream removed" : "Class deleted",
        description: `${deleting.name} has been removed.`,
      });
      setDeleting(null);
      loadData();
    } catch (err) {
      // Shown in the dialog, which stays open so the admin can read why and cancel
      setDeleteError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleEnrollStudent = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedStudentForEnrollment || !enrollmentForm.definitionId) {
      toast({ title: "Error", description: "Please select a student and classroom", variant: "destructive" });
      return;
    }

    setEnrollmentFormState({ ...enrollmentFormState, isLoading: true });

    try {
      await enrollStudent.mutateAsync({
        definitionId: enrollmentForm.definitionId,
        schoolId: schoolId!,
        payload: {
          studentId: selectedStudentForEnrollment,
          startDate: new Date(enrollmentForm.startDate).toISOString(),
        },
      });

      setSelectedStudentForEnrollment("");
      startDateTouched.current = false;
      setEnrollmentForm({ studentId: "", definitionId: "", startDate: defaultStartDate });
      setEnrollmentFormState({ isOpen: false, isLoading: false, editingId: null });
      toast({ title: "Success", description: "Student enrolled successfully" });
    } catch (error: any) {
      toast({ title: "Error", description: error?.message || "Failed to enroll student", variant: "destructive" });
    } finally {
      setEnrollmentFormState({ ...enrollmentFormState, isLoading: false });
    }
  }

  // if (isLoadingData) {
  //   return (
  //     <AppLayout title="Classes" description="Manage classroom definitions">
  //       <div className="flex items-center justify-center min-h-[400px]">
  //         <Loader2 className="h-8 w-8 text-primary animate-spin" />
  //       </div>
  //     </AppLayout>
  //   );
  // }

  const getClassroomName = (id: string) => {
    return classrooms.find((c: any) => c.id === id)?.name || "Unknown";
  };

  return (
    <AppLayout
      title="Classes"
      description="Manage classroom definitions for your school"
      breadcrumbs={[{ label: "Classes" }]}
    >
      <Tabs defaultValue="definitions" className="w-full">

        {/* Classroom Definitions Tab */}
        <TabsContent value="definitions" className="space-y-4">
          {/* {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )} */}

          {/* Fills the visible page (header, padding and page title take ~14rem); the class list scrolls inside */}
          <Card className="border-slate-200 flex flex-col lg:h-[calc(100vh-14rem)] lg:min-h-[480px]">
            <CardHeader className="pb-0">
              {/* <CardTitle>Create and Manage Classroom Definitions</CardTitle> */}
              {/* <CardDescription>Create and manage classroom levels for your school</CardDescription> */}
            </CardHeader>
            <CardContent className="flex-1 min-h-0">
              <div className={`grid grid-cols-1 gap-6 lg:h-full ${canManage ? "lg:grid-cols-2" : ""}`}>
                {/* Left: List */}
                <div className="min-h-0 flex flex-col">
                  {/* List heading, level with the form's heading; Refresh belongs to the list it reloads */}
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-slate-900">
                      Classes
                      {classrooms.length > 0 && (
                        <span className="ml-2 text-sm font-normal text-slate-500">
                          {classrooms.filter((c: ClassroomDefinition) => !c.parent_id).length}
                        </span>
                      )}
                    </h3>
                    <Button variant="ghost" size="sm" className="text-slate-600" onClick={() => loadData()} disabled={isLoadingData} aria-busy={isLoadingData}>
                      <RefreshCw className={`mr-1.5 h-4 w-4 ${isLoadingData ? "animate-spin" : ""}`} />
                      {isLoadingData ? "Refreshing…" : "Refresh"}
                    </Button>
                  </div>
                  {isLoadingData && classrooms.length === 0 ? (
                    <div className="space-y-2 flex flex-col items-center justify-center text-center">
                      {/* <Loader2 className="h-4 w-4 text-primary animate-spin mb-2" /> */}
                      <Skeleton className="h-16 w-full" />
                      <Skeleton className="h-16 w-full" />
                    </div>
                  ) : classrooms.length === 0 ? (
                    <div className="flex flex-col items-center justify-center min-h-[300px] text-center">
                      <AlertCircle className="h-8 w-8 text-slate-300 mb-2" />
                      <p className="text-slate-500">No classroom definitions yet.</p>
                      <p className="text-sm text-slate-400 mt-1">Create one to get started</p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[400px] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-y-auto pr-2">
                      {classesWithStreams(classrooms as ClassroomDefinition[]).map(({ cls: classroom, streams }) => (
                        <div key={classroom.id} className="border border-slate-200 rounded-lg">
                          <div className="p-4 hover:bg-slate-50 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <h4 className="font-semibold text-slate-900">{classroom.name}</h4>
                              <span className="text-xs bg-slate-100 px-2 py-1 rounded text-slate-600">{classroom.level}</span>
                              <span className="text-xs bg-slate-200 px-2 py-1 rounded text-slate-700">#{classroom.ordinal}</span>
                              {streams.length > 0 && (
                                <span className="text-xs text-slate-500">{streams.length} stream{streams.length === 1 ? "" : "s"}</span>
                              )}
                              {/* A class split into streams has a teacher per stream instead */}
                              {!(usesStreams && streams.length > 0) && (
                                <button
                                  type="button"
                                  disabled={!canManage}
                                  onClick={() => openTeacher(classroom)}
                                  className={`text-xs ${teacherLabel(classroom) ? "text-slate-600" : "text-slate-400"} ${canManage ? "hover:text-primary hover:underline" : "cursor-default"}`}
                                  title={canManage ? "Change the class teacher" : undefined}
                                >
                                  <UserCheck className="mr-1 inline h-3.5 w-3.5" />
                                  {teacherLabel(classroom) ?? (canManage ? "Assign class teacher" : "No class teacher")}
                                </button>
                              )}
                            </div>
                            {canManage && <div className="flex gap-2">
                              {usesStreams && (
                                <Button size="sm" variant="ghost" onClick={() => openAddStream(classroom)} className="h-8" title="Add a stream">
                                  <Plus className="h-3.5 w-3.5 mr-1" /> Stream
                                </Button>
                              )}
                              <Button size="sm" variant="ghost" onClick={() => handleEditClassroom(classroom)} className="h-8">
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="sm" variant="ghost" className="text-destructive h-8" onClick={() => handleDeleteClassroom(classroom.id)}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>}
                          </div>
                          {usesStreams && streams.length > 0 && (
                            <ul className="border-t border-slate-100 bg-slate-50/60">
                              {streams.map((stream) => (
                                <li key={stream.id} className="flex items-center justify-between py-2 pl-8 pr-4 text-sm">
                                  <span className="flex items-center gap-3">
                                    <span className="text-slate-700">{stream.name}</span>
                                    <button
                                      type="button"
                                      disabled={!canManage}
                                      onClick={() => openTeacher(stream)}
                                      className={`text-xs ${teacherLabel(stream) ? "text-slate-600" : "text-slate-400"} ${canManage ? "hover:text-primary hover:underline" : "cursor-default"}`}
                                      title={canManage ? "Change the class teacher" : undefined}
                                    >
                                      <UserCheck className="mr-1 inline h-3.5 w-3.5" />
                                      {teacherLabel(stream) ?? (canManage ? "Assign class teacher" : "No class teacher")}
                                    </button>
                                  </span>
                                  {canManage && <div className="flex gap-2">
                                    <Button size="sm" variant="ghost" onClick={() => openRenameStream(stream)} className="h-7" title="Rename stream">
                                      <Edit2 className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button size="sm" variant="ghost" className="text-destructive h-7" onClick={() => handleDeleteClassroom(stream.id)} title="Remove stream">
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right: Form (admins only) */}
                {canManage && <div className="border border-slate-200 rounded-lg p-6 bg-slate-50 lg:overflow-y-auto">
                  <h3 className="font-semibold text-slate-900 mb-4">
                    {classroomForm.editingId ? "Edit Classroom" : "Create New Classroom"}
                  </h3>
                  {(classroomServerError || classroomServerErrorList.length > 0) && (
                    <Alert variant="destructive" className="mb-4">
                      {classroomServerErrorList.length === 0 && <AlertCircle className="h-4 w-4" />}
                      <AlertDescription>
                        {classroomServerError && classroomServerErrorList.length === 0 && <div>{classroomServerError}</div>}
                        {classroomServerErrorList.length > 0 && (
                          <ul className="mt-2 ml-4 list-disc space-y-1">
                            {Array.from(new Set(classroomServerErrorList)).map((err, idx) => (
                              <li key={idx}>{err}</li>
                            ))}
                          </ul>
                        )}
                      </AlertDescription>
                    </Alert>
                  )}
                  <form onSubmit={handleSubmit(handleSaveClassroom)} className="space-y-4">
                    <div>
                      <Label htmlFor="class-name">Classroom Name *</Label>
                      <Input id="class-name" placeholder="e.g., Senior 1" {...register("name", {
                        required: "Classroom name is required",
                        minLength: { value: 3, message: "Name must be at least 3 characters" },
                        validate: value => value.trim().length > 0 || "Name cannot be empty"
                      })} />
                      {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name.message as string}</p>}
                    </div>
                    {selectedTenant?.institutionType === "SECONDARY_SCHOOL" ? (
                      <div>
                        <Label htmlFor="class-level">Level *</Label>
                        <Controller
                          name="level"
                          control={control}
                          rules={{ required: "Level is required" }}
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                              <SelectTrigger id="class-level">
                                <SelectValue placeholder="Select level" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="O-Level">O-Level</SelectItem>
                                <SelectItem value="A-Level">A-Level</SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                        />
                        {errors.level && <p className="text-xs text-red-500 mt-1">{errors.level.message as string}</p>}
                      </div>
                    ) : (
                      <div>
                        <Label htmlFor="class-level">Level *</Label>
                        <Input id="class-level" placeholder="e.g., Senior" {...register("level", {
                        required: "Level is required",
                        minLength: { value: 2, message: "Level must be at least 2 characters" },
                        validate: value => value.trim().length > 0 || "Level cannot be empty"
                      })} />
                      {errors.level && <p className="text-xs text-red-500 mt-1">{errors.level.message as string}</p>}
                    </div>
                    )}
                    <div>
                      <Label htmlFor="class-ordinal">Ordinal *</Label>
                      <Input id="class-ordinal" type="number" min={1} placeholder="e.g., 1" {...register("ordinal", {
                        required: "Ordinal is required",
                        valueAsNumber: true,
                        min: { value: 1, message: "Ordinal must be a positive integer" },
                        validate: value => Number.isInteger(value) && value > 0 || "Ordinal must be a positive integer"
                      })} />
                      {errors.ordinal && <p className="text-xs text-red-500 mt-1">{errors.ordinal.message as string}</p>}
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="submit"
                        disabled={classroomForm.isLoading || !isValid}
                        className="flex-1 gap-2"
                      >
                        {classroomForm.isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                        {classroomForm.editingId ? "Update" : "Create"}
                      </Button>
                      {classroomForm.editingId && (
                        <Button type="button" variant="outline" onClick={() => { reset({ name: "", level: "", ordinal: 1 }); setClassroomForm({ isOpen: false, isLoading: false, editingId: null }); }}>
                          Cancel
                        </Button>
                      )}
                    </div>
                  </form>
                </div>}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Enroll in Class Tab */}
        <TabsContent value="enrollments" className="space-y-4">
          <Card className="border-slate-200">
            <CardHeader>
              <CardTitle>Enroll Student in Class</CardTitle>
              <CardDescription>Enroll a student into a classroom</CardDescription>
            </CardHeader>
            <CardContent>
              {classrooms.length === 0 ? (
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    No classroom definitions available. Please create a classroom first.
                  </AlertDescription>
                </Alert>
              ) : (
                <>
                  <form onSubmit={handleEnrollStudent} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="student">Select Student</Label>
                      <Select value={selectedStudentForEnrollment} onValueChange={setSelectedStudentForEnrollment}>
                        <SelectTrigger loading={studentsLoading}>
                          <SelectValue placeholder="Choose a student" />
                        </SelectTrigger>
                        <SelectContent>
                          {students.map((student: any) => (
                            <SelectItem key={student.id} value={student.id}>
                              {student.student_no} - {student.first_name} {student.last_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="classroom">Select Classroom</Label>
                      <Select value={enrollmentForm.definitionId} onValueChange={(value) => setEnrollmentForm({ ...enrollmentForm, definitionId: value })}>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose a classroom" />
                        </SelectTrigger>
                        <SelectContent>
                          {enrollableClasses(classrooms as ClassroomDefinition[]).map((classroom: any) => (
                            <SelectItem key={classroom.id} value={classroom.id}>
                              {classroom.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="startDate">Start Date</Label>
                      <Input
                        id="startDate"
                        type="date"
                        value={enrollmentForm.startDate}
                        onChange={(e) => { startDateTouched.current = true; setEnrollmentForm({ ...enrollmentForm, startDate: e.target.value }); }}
                        required
                      />
                    </div>

                    <Alert>
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>
                        Endpoint: POST /classroom-definitions/{"{definitionId}"}/enrollments?schoolId={schoolId}
                      </AlertDescription>
                    </Alert>

                    <Button type="submit" disabled={enrollmentFormState.isLoading} className="w-full">
                      {enrollmentFormState.isLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Enrolling...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="mr-2 h-4 w-4" />
                          Enroll Student
                        </>
                      )}
                    </Button>
                  </form>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!teacherFor} onOpenChange={(o) => !o && !teacherSaving && setTeacherFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Class Teacher for {teacherFor?.name}</DialogTitle>
            <DialogDescription>The teacher who manages this class. One teacher can manage more than one class.</DialogDescription>
          </DialogHeader>
          {staff.isLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : staff.error ? (
            <p className="text-sm text-red-600">{(staff.error as Error).message}</p>
          ) : (staff.data ?? []).length === 0 ? (
            <p className="text-sm text-slate-600">
              Your school has no teachers on Atom yet. Add them in System Users, then come back.
            </p>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="class-teacher">Teacher</Label>
              <Select value={teacherId} onValueChange={(v) => { setTeacherId(v); setTeacherError(null); }}>
                <SelectTrigger id="class-teacher"><SelectValue placeholder="Choose a teacher" /></SelectTrigger>
                <SelectContent>
                  {(staff.data ?? []).map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.first_name} {u.last_name}
                      {u.role === "SCHOOL_ADMIN" && <span className="ml-2 text-slate-400">· School Admin</span>}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {teacherError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{teacherError}</AlertDescription>
            </Alert>
          )}
          <DialogFooter className="gap-2 sm:justify-between">
            {teacherFor?.class_teacher ? (
              <Button variant="ghost" className="text-destructive" disabled={teacherSaving} onClick={() => saveTeacher(null)}>
                Remove class teacher
              </Button>
            ) : <span />}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setTeacherFor(null)} disabled={teacherSaving}>Cancel</Button>
              <Button
                onClick={() => saveTeacher(teacherId)}
                disabled={teacherSaving || !teacherId || teacherId === teacherFor?.class_teacher?.id}
              >
                {teacherSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && !deleteBusy && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{deleting?.parent_id ? `Remove the stream ${deleting?.name}?` : `Delete ${deleting?.name}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.parent_id
                ? "The stream is taken off the class list. Its past enrollments and results are kept."
                : "The class is taken off the class list and can't be chosen for new enrollments. Its past enrollments and results are kept."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{deleteError}</AlertDescription>
            </Alert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteBusy}>{deleteError ? "Close" : "Cancel"}</AlertDialogCancel>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleteBusy}>
              {deleteBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {deleting?.parent_id ? "Remove stream" : "Delete class"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!streamDialog} onOpenChange={(o) => !o && !savingStream && setStreamDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{streamDialog?.mode === "add" ? `Add streams to ${streamPrefix}` : "Rename stream"}</DialogTitle>
            <DialogDescription>
              {streamDialog?.mode === "add"
                ? "Students are enrolled into a stream once a class has streams. Each stream has its own results and class position."
                : "The stream keeps its students and results."}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              saveStream();
            }}
          >
            <Label htmlFor="stream-name">{streamDialog?.mode === "add" ? "Stream names" : "Stream name"}</Label>
            {streamDialog?.mode === "add" ? (
              <>
                {/* Tags: each name becomes a chip on comma / Enter; Backspace on an empty box removes the last */}
                <div
                  className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1.5 focus-within:ring-2 focus-within:ring-ring"
                  onClick={() => document.getElementById("stream-name")?.focus()}
                >
                  {streamNames(streamName).map((n) => (
                    <span key={n} className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-sm font-medium text-blue-800">
                      {n}
                      <button
                        type="button"
                        className="text-blue-500 hover:text-blue-900"
                        aria-label={`Remove ${n}`}
                        onClick={(e) => { e.stopPropagation(); removeStreamTag(n); }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <input
                    id="stream-name"
                    autoFocus
                    maxLength={30}
                    className="min-w-[8rem] flex-1 bg-transparent py-0.5 text-sm outline-none placeholder:text-muted-foreground"
                    value={streamDraft}
                    placeholder={streamName ? "Add another…" : "e.g. East, West, North"}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v.includes(",")) commitDraft(v);
                      else setStreamDraft(v);
                    }}
                    onPaste={(e) => {
                      const text = e.clipboardData.getData("text");
                      if (/[,\n]/.test(text)) { e.preventDefault(); commitDraft(streamDraft + text); }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && streamDraft.trim()) { e.preventDefault(); commitDraft(streamDraft); }
                      else if (e.key === "Backspace" && !streamDraft) {
                        const names = streamNames(streamName);
                        if (names.length) { e.preventDefault(); setStreamName(names.slice(0, -1).join(", ")); setStreamDraft(names[names.length - 1]); }
                      }
                    }}
                    onBlur={() => streamDraft.trim() && commitDraft(streamDraft)}
                  />
                </div>
                <p className="text-xs text-slate-500">Type a name and press comma or Enter. Add as many as you need.</p>
                {pendingStreams().length > 0 && (
                  <p className="text-xs text-slate-500">Creates: {pendingStreams().map((n) => `${streamPrefix} ${n}`).join(", ")}</p>
                )}
              </>
            ) : (
              <>
                <Input
                  id="stream-name"
                  autoFocus
                  maxLength={30}
                  value={streamName}
                  onChange={(e) => setStreamName(e.target.value)}
                  placeholder="e.g. East"
                />
                {streamName.trim() && <p className="text-xs text-slate-500">Full name: {streamPrefix} {streamName.trim()}</p>}
              </>
            )}
            {streamError && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{streamError}</AlertDescription>
              </Alert>
            )}
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStreamDialog(null)} disabled={savingStream}>Cancel</Button>
            <Button
              onClick={saveStream}
              disabled={savingStream || (streamDialog?.mode === "add" ? !pendingStreams().length : !streamName.trim())}
            >
              {savingStream && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {streamDialog?.mode === "add" ? (pendingStreams().length > 1 ? `Add ${pendingStreams().length} streams` : "Add stream") : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
