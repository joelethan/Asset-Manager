import { useCurrentRole } from "@/context/TenantContext";
import { errorMessage } from "@/lib/chat-stream";
import { OptimizedImage } from "@/components/common/OptimizedImage";
import { Skeleton } from "@/components/ui/skeleton";
import { ImageUpload } from "@/components/common/ImageUpload";
import { useProfile } from "@/context/ProfileContext";
import { canManageSchoolSetup } from "@/lib/roles";
import { AppLayout } from "@/components/layout/AppLayout";
import StudentsTable from "@/components/StudentsTable";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStructure } from "@/context/StructureContext";
import { useTenant } from "@/context/TenantContext";
import { useCreateStudent, useStudentDirectory } from "@/hooks/use-students";
import { useToast } from "@/hooks/use-toast";
import { academicYearsApi, assessmentsApi, classroomDefinitionsApi, enrollmentsApi, type EnrolledClass, type Standing, studentsApi, subjectsApi, termTemplatesApi } from "@/lib/api";
import { AlertCircle, ArrowRight, CheckCircle2, DownloadCloud, Loader2, Plus, Trash2, UploadCloud, Users } from "lucide-react";
import { ChangeEvent, useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import ViewStudent from "./Students/ViewStudent";

interface Student {
  id: string;
  school_id: string;
  student_no: string;
  reg_no: string;
  first_name: string;
  last_name: string;
  email?: string;
  phone?: string;
}

interface FormState {
  isOpen: boolean;
  isLoading: boolean;
  editingId: string | null;
}

interface StudentFormData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  gender: string;
  dateOfBirth: string;
  address: string;
  avatarUrl: string;
}

interface AcademicYear {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  termTemplateId: string;
}

interface TermTemplate {
  id: string;
  name: string;
  structure: Term[];
}

interface Term {
  id: string;
  name: string;
  ordinal: number;
}

interface Subject {
  id: string;
  name: string;
  code: string;
}

interface Assessment {
  id: string;
  school_id: string;
  term_id: string;
  subject_id: string;
  name: string;
  type: string;
  max_score: string;
  weight: string;
  date?: string;
}

interface AssessmentFormData {
  termId: string;
  subjectId: string;
  name: string;
  type: string;
  maxScore: string;
  weight: string;
  date: string;
}

export default function Students() {
  const currentRole = useCurrentRole();
  // Teachers and bursars can view students but not upload or enrol them
  const canManage = canManageSchoolSetup(currentRole);
  const { toast } = useToast();
  const { selectedTenant } = useTenant();
  const { structure, fetchStructure } = useStructure();
  const { activeStudentTab, setActiveStudentTab } = useStructure();
  const schoolId = selectedTenant?.id as string;

  // Form setup with react-hook-form
  const {
    register,
    control,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<StudentFormData>({
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      gender: "",
      dateOfBirth: "",
      address: "",
      avatarUrl: "",
    },
  });

  const firstNameValue = watch("firstName");
  const lastNameValue = watch("lastName");

  // Student states and queries
  const { data: studentsData, refetch: refetchStudents, isLoading: loadingStudents } = useStudentDirectory(schoolId);
  /** Directory filter: everyone, or one standing */
  const [standingFilter, setStandingFilter] = useState<"ALL" | Standing>("ALL");
  const createStudent = useCreateStudent();

  // Bulk enrollment states
  const [selectedStudents, setSelectedStudents] = useState<Student[]>([]);
  const [enrollmentStartDate, setEnrollmentStartDate] = useState<string>("");
  const [bulkEnrolling, setBulkEnrolling] = useState(false);
  const [selectedYear, setSelectedYear] = useState<string>("");
  const [selectedDefinition, setSelectedDefinition] = useState<string>("");
  const [years, setYears] = useState<any[]>([]);
  const [definitions, setDefinitions] = useState<any[]>([]);
  const [loadingYears, setLoadingYears] = useState(false);
  const [loadingDefinitions, setLoadingDefinitions] = useState(false);

  // Student enrollments viewing states
  const [viewYear, setViewYear] = useState<string>("");
  const [viewDefinition, setViewDefinition] = useState<string>("");
  const [viewYears, setViewYears] = useState<any[]>([]);
  const [viewDefinitions, setViewDefinitions] = useState<any[]>([]);
  const [enrolledStudents, setEnrolledStudents] = useState<any[]>([]);
  const [loadedView, setLoadedView] = useState<{ year: string; definition: string } | null>(null);
  const [loadingViewYears, setLoadingViewYears] = useState(false);
  const [loadingViewDefinitions, setLoadingViewDefinitions] = useState(false);

  // Assessment states
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string | null>(null);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [assessmentSubjects, setAssessmentSubjects] = useState<Subject[]>([]);
  const [assessmentLoading, setAssessmentLoading] = useState(false);
  const [assessmentForm, setAssessmentForm] = useState<AssessmentFormData>({
    termId: "",
    subjectId: "",
    name: "",
    type: "exam",
    maxScore: "100",
    weight: "0.4",
    date: new Date().toISOString().split("T")[0],
  });

  // Fetch academic years and subjects on mount for assessments tab
  useEffect(() => {
    if (schoolId && activeStudentTab === "assessments-view") {
      fetchAcademicYears();
    }
  }, [schoolId, activeStudentTab]);

  // Fetch assessment subjects on mount
  useEffect(() => {
    if (schoolId) {
      fetchAssessmentSubjects();
    }
  }, [schoolId]);

  // Fetch terms when academic year is selected
  useEffect(() => {
    if (selectedYearId && activeStudentTab === "assessments-create") {
      const selectedYear = academicYears.find((y: AcademicYear) => y.id === selectedYearId);
      if (selectedYear) {
        fetchTerms(selectedYear.termTemplateId);
        fetchAssessments();
      }
    }
  }, [selectedYearId, activeStudentTab, academicYears]);

  // Fetch structure on mount
  useEffect(() => {
    if (schoolId && !structure) {
      fetchStructure(schoolId);
    }
  }, [schoolId, structure]);

  const [loadingEnrolled, setLoadingEnrolled] = useState(false);

  /** Uploaded to Cloudinary as soon as it is picked; saved with the student */
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const students = Array.isArray(studentsData) ? studentsData : studentsData?.data ?? [];
  const standingCount = (st: Standing) => students.filter((x: any) => x.placement?.standing === st).length;
  const shownStudents = standingFilter === "ALL" ? students : students.filter((x: any) => x.placement?.standing === standingFilter);

  // Enrolments on screen match the current selection (changing year or class hides the old list)
  const isViewLoaded = !!loadedView && loadedView.year === viewYear && loadedView.definition === viewDefinition;

  // The year picked decides the question: the current year = "who is in this class now";
  // a past year = "who was in this class that year" (with what happened to each)
  const viewYearObj: any = structure?.years?.find((y: any) => String(y.id) === viewYear);
  const isCurrentYear = (() => {
    if (!viewYearObj) return false;
    const now = Date.now();
    return viewYearObj.status === "active" || (+new Date(viewYearObj.start_date) <= now && now <= +new Date(viewYearObj.end_date));
  })();
  const [showLeavers, setShowLeavers] = useState(false);
  const leavers = enrolledStudents.filter((e: any) => e.outcome && e.outcome.status !== "active");
  const visibleEnrolled = isCurrentYear && !showLeavers ? enrolledStudents.filter((e: any) => !e.outcome || e.outcome.status === "active") : enrolledStudents;
  const viewClassName = structure?.definitionsOptions?.find((d: any) => String(d.id) === viewDefinition)?.name ?? "this class";
  const viewYearName = structure?.years?.find((y: any) => String(y.id) === viewYear)?.name ?? "this year";

  // Upload state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);

  const handleCreateStudent = async (data: StudentFormData) => {
    try {
      const payload: any = { ...data, avatarUrl: avatarUrl ?? undefined };

      await createStudent.mutateAsync({ schoolId: schoolId!, data: payload });

      reset();
      setAvatarUrl(null);
      toast({ title: "Success", description: "Student created successfully" });
      refetchStudents();
    } catch (error: any) {
      toast({ title: "Error", description: error?.message || "Failed to create student", variant: "destructive" });
    }
  };

  const handleBulkEnroll = async () => {
    if (selectedStudents.length === 0) {
      toast({ title: "No students selected", description: "Please select at least one student", variant: "destructive" });
      return;
    }
    if (!enrollmentStartDate) {
      toast({ title: "No start date", description: "Please select an enrollment start date", variant: "destructive" });
      return;
    }

    // Load years and navigate to enrollments tab
    setLoadingYears(true);
    try {
      const res = await academicYearsApi.list(schoolId);
      const data = await res.json();
      setYears(Array.isArray(data) ? data : data?.data || []);
      setActiveStudentTab("enrollments");
    } catch (error: any) {
      toast({ title: "Error", description: "Failed to load academic years", variant: "destructive" });
    } finally {
      setLoadingYears(false);
    }
  };

  const handleYearChange = async (yearId: string) => {
    setSelectedYear(yearId);
    setSelectedDefinition("");
    setLoadingDefinitions(true);
    try {
      const res = await classroomDefinitionsApi.list(schoolId);
      const data = await res.json();
      setDefinitions(Array.isArray(data) ? data : data?.data || []);
    } catch (error: any) {
      toast({ title: "Error", description: "Failed to load classroom definitions", variant: "destructive" });
    } finally {
      setLoadingDefinitions(false);
    }
  };

  const handleConfirmEnrollment = async () => {
    if (!selectedYear) {
      toast({ title: "No year selected", description: "Please select an academic year", variant: "destructive" });
      return;
    }
    if (!selectedDefinition) {
      toast({ title: "No definition selected", description: "Please select a classroom definition", variant: "destructive" });
      return;
    }

    setBulkEnrolling(true);
    try {
      const enrollments = selectedStudents.map((student: any) => ({
        studentId: student.id,
        startDate: new Date(enrollmentStartDate).toISOString(),
      }));

      await enrollmentsApi.bulkCreate(
        selectedYear,
        selectedDefinition,
        schoolId,
        { enrollments }
      );

      toast({ title: "Success", description: `${selectedStudents.length} students enrolled successfully` });
      setSelectedStudents([]);
      setEnrollmentStartDate("");
      setSelectedYear("");
      setSelectedDefinition("");
      refetchStudents();
      setActiveStudentTab("students");
    } catch (error: any) {
      toast({ title: "Error", description: error?.message || "Failed to enroll students", variant: "destructive" });
    } finally {
      setBulkEnrolling(false);
    }
  };

  const handleLoadViewYears = async () => {
    setLoadingViewYears(true);
    try {
      const res = await academicYearsApi.list(schoolId);
      const data = await res.json();
      setViewYears(Array.isArray(data) ? data : data?.data || []);
    } catch (error: any) {
      toast({ title: "Error", description: "Failed to load academic years", variant: "destructive" });
    } finally {
      setLoadingViewYears(false);
    }
  };

  const handleViewYearChange = async (yearId: string) => {
    setViewYear(yearId);
    setViewDefinition("");
    setEnrolledStudents([]);
    setLoadingViewDefinitions(true);
    try {
      const res = await classroomDefinitionsApi.list(schoolId);
      const data = await res.json();
      setViewDefinitions(Array.isArray(data) ? data : data?.data || []);
    } catch (error: any) {
      toast({ title: "Error", description: "Failed to load classroom definitions", variant: "destructive" });
    } finally {
      setLoadingViewDefinitions(false);
    }
  };

  const handleViewDefinitionChange = async (definitionId: string) => {
    setViewDefinition(definitionId);
    setLoadingEnrolled(true);
    try {
      const res = await enrollmentsApi.list(viewYear, schoolId, definitionId);
      if (!res.ok) throw new Error(await errorMessage(res, "Failed to load enrolled students"));
      // { academicYear, classroomDefinition, studentCount, students: [...] }
      const data: EnrolledClass = await res.json();
      setEnrolledStudents(data.students ?? []);
      setLoadedView({ year: viewYear, definition: definitionId });
    } catch (error: any) {
      toast({ title: "Couldn't load the class", description: error?.message || "Failed to load enrolled students", variant: "destructive" });
      setEnrolledStudents([]);
      setLoadedView(null);
    } finally {
      setLoadingEnrolled(false);
    }
  };

  // Add loading state for template download
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    try {
      const res = await studentsApi.templateDownload();
      if (!res.ok) throw new Error("Failed to download template");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "students_template";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({ title: "Downloaded", description: "Template downloaded" });
    } catch (error: any) {
      toast({ title: "Error", description: error?.message || "Failed to download template", variant: "destructive" });
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleUploadChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setUploadFile(file);
  };

  const handleUploadSubmit = async () => {
    if (!uploadFile) {
      toast({ title: "No file", description: "Please select a file to upload", variant: "destructive" });
      return;
    }
    setUploading(true);
    setUploadErrors([]);
    try {
      const fd = new FormData();
      fd.append("file", uploadFile);
      const res = await studentsApi.importStudents(schoolId!, fd);
      if (!res.ok) {
        let errorMsg = "Upload failed";
        let errors: string[] = [];
        try {
          const data = await res.json();
          if (Array.isArray(data.error.errors)) {
            if (typeof data.error.errors[0] === "string") {
              errors = data.error.errors;
            } else if (typeof data.error.errors[0] === "object" && data.error.errors[0].message) {
              errors = data.error.errors.map((e: any) => e.message);
            }
          }
        } catch {
          errorMsg = await res.text();
        }
        setUploadErrors(errors.length > 0 ? errors : [errorMsg]);
        toast({ title: "Error", description: errorMsg, variant: "destructive" });
        return;
      }
      toast({ title: "Success", description: "Students uploaded successfully" });
      setUploadFile(null);
      refetchStudents();
    } catch (error: any) {
      // Use error?.errors if available, otherwise fallback to generic message
      if (error?.errors && Array.isArray(error.errors)) {
        setUploadErrors(error.errors);
      } else {
        setUploadErrors([error?.message || "Failed to upload file"]);
      }
      toast({ title: "Error", description: error?.errors ? error.errors.join(", ") : (error?.message || "Failed to upload file"), variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  // Assessment functions
  const fetchAcademicYears = async () => {
    try {
      const response = await academicYearsApi.list(schoolId);
      if (!response.ok) throw new Error("Failed to fetch academic years");
      const data = await response.json();
      const years = Array.isArray(data) ? data : data.data || [];
      setAcademicYears(years);

      // Auto-select first year if available
      if (years.length > 0) {
        setSelectedYearId(years[0].id);
      }
    } catch (error) {
      console.warn("Failed to fetch academic years");
      toast({ title: "Error", description: "Failed to fetch academic years", variant: "destructive" });
    }
  };

  const fetchAssessments = async () => {
    try {
      const response = await fetch(`/api/schools/${schoolId}/assessments`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` },
      });
      if (!response.ok) throw new Error("Failed to fetch assessments");
      const data = await response.json();
      setAssessments(Array.isArray(data) ? data : data.data || []);
    } catch (error) {
      console.warn("Failed to fetch assessments");
    }
  };

  const fetchAssessmentSubjects = async () => {
    try {
      const response = await subjectsApi.list(schoolId);
      if (!response.ok) throw new Error("Failed to fetch subjects");
      const data = await response.json();
      setAssessmentSubjects(Array.isArray(data) ? data : data.data || []);
    } catch (error) {
      console.warn("Failed to fetch subjects");
      toast({ title: "Error", description: "Failed to fetch subjects", variant: "destructive" });
    }
  };

  const fetchTerms = async (termTemplateId: string) => {
    try {
      const response = await termTemplatesApi.get(schoolId, termTemplateId);
      if (!response.ok) throw new Error("Failed to fetch term template");
      const data = await response.json();
      const template: TermTemplate = Array.isArray(data) ? data[0] : data;
      const termList = template.structure || [];
      setTerms(termList);
      // Reset term selection when year changes
      setAssessmentForm((prev: AssessmentFormData) => ({ ...prev, termId: "" }));
    } catch (error) {
      console.warn("Failed to fetch term template");
      toast({ title: "Error", description: "Failed to fetch term template", variant: "destructive" });
    }
  };

  const handleCreateAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssessmentLoading(true);

    try {
      const response = await assessmentsApi.create(schoolId, {
        termId: assessmentForm.termId,
        subjectId: assessmentForm.subjectId,
        name: assessmentForm.name,
        type: assessmentForm.type,
        maxScore: parseFloat(assessmentForm.maxScore),
        weight: parseFloat(assessmentForm.weight),
        date: new Date(assessmentForm.date).toISOString(),
      });

      if (!response.ok) throw new Error("Failed to create assessment");

      const newAssessment = await response.json();
      setAssessments([...assessments, newAssessment]);
      setAssessmentForm({
        termId: "",
        subjectId: "",
        name: "",
        type: "exam",
        maxScore: "100",
        weight: "0.4",
        date: new Date().toISOString().split("T")[0],
      });
      toast({ title: "Success", description: "Assessment created successfully" });
    } catch (error) {
      toast({ title: "Error", description: "Failed to create assessment", variant: "destructive" });
    } finally {
      setAssessmentLoading(false);
    }
  };

  const handleDeleteAssessment = async (assessmentId: string) => {
    if (!confirm("Are you sure you want to delete this assessment?")) return;

    try {
      const response = await assessmentsApi.delete(schoolId, assessmentId);

      if (!response.ok) throw new Error("Failed to delete assessment");

      setAssessments(assessments.filter((a: Assessment) => a.id !== assessmentId));
      toast({ title: "Success", description: "Assessment deleted successfully" });
    } catch (error) {
      toast({ title: "Error", description: "Failed to delete assessment", variant: "destructive" });
    }
  };

  return (
    <AppLayout
      title="Students"
      description="Manage students and their enrollments"
      breadcrumbs={[{ label: "Students" }]}
    >
      <Tabs value={activeStudentTab} onValueChange={setActiveStudentTab} className="w-full">
        <TabsList className={`grid w-full border-b ${canManage ? "grid-cols-4" : "grid-cols-3"}`}>
          <TabsTrigger value="students">Student Directory</TabsTrigger>
          {/* <TabsTrigger value="create">Create Student</TabsTrigger> */}
          {canManage && <TabsTrigger value="student-uploads">Student Uploads</TabsTrigger>}
          <TabsTrigger value="student-enrollments">Student Enrollments</TabsTrigger>
          <TabsTrigger value="view-student">Student Details</TabsTrigger>
          {/* <TabsTrigger value="assessments-view">Assessments</TabsTrigger>
          <TabsTrigger value="assessments-create">Create Assessment</TabsTrigger> */}
        </TabsList>

        <TabsContent value="view-student" className="space-y-4">
          <ViewStudent />
        </TabsContent>

        {/* Students Directory Tab */}
        <TabsContent value="students" className="space-y-4">
          {canManage && selectedStudents.length > 0 && (
            <Card className="border-blue-200 bg-blue-50">
              <CardContent className="py-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Users className="h-5 w-5 text-blue-600" />
                    <div>
                      <p className="font-semibold text-blue-900">{selectedStudents.length} student(s) selected</p>
                      <p className="text-sm text-blue-700">Ready to enroll in a class</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Label htmlFor="enrollmentDate" className="text-sm">Start Date</Label>
                    <Input
                      id="enrollmentDate"
                      type="date"
                      value={enrollmentStartDate}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => setEnrollmentStartDate(e.target.value)}
                      className="max-w-xs"
                    />

                    <Button
                      onClick={handleBulkEnroll}
                      disabled={loadingYears || !enrollmentStartDate}
                      className="bg-blue-600 hover:bg-blue-700"
                    >
                      {loadingYears ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Loading...
                        </>
                      ) : (
                        <>
                          <ArrowRight className="mr-2 h-4 w-4" />
                          Bulk Enroll
                        </>
                      )}
                    </Button>

                    <Button
                      variant="outline"
                      onClick={() => {
                        setSelectedStudents([]);
                        setEnrollmentStartDate("");
                      }}
                    >
                      Clear
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
          {loadingStudents || (!studentsData && !!schoolId) ? (
            <StudentsTableSkeleton />
          ) : students.length === 0 ? (
            <Card className="border-slate-200">
              <CardContent className="pt-6">
                <div className="flex flex-col items-center justify-center min-h-[300px] text-center">
                  <AlertCircle className="h-8 w-8 text-slate-400 mb-4" />
                  <h3 className="text-lg font-semibold text-slate-900">No students yet</h3>
                  <p className="text-slate-500 max-w-sm mt-2">{canManage ? "Create your first student to get started." : "Your school admin hasn't added any students yet."}</p>
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter students">
              {([
                ["ALL", "All", students.length],
                ["IN_CLASS", "In a class", standingCount("IN_CLASS")],
                ["NOT_ENROLLED", "Not enrolled yet", standingCount("NOT_ENROLLED")],
                ["COMPLETED", "Completed", standingCount("COMPLETED")],
                ["LEFT", "Left", standingCount("LEFT")],
              ] as const).map(([key, label, n]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={standingFilter === key}
                  onClick={() => setStandingFilter(key)}
                  className={`rounded-full border px-3 py-1 text-sm transition ${
                    standingFilter === key ? "border-primary bg-primary text-primary-foreground" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  }`}
                >
                  {label} <span className={standingFilter === key ? "opacity-80" : "text-slate-400"}>{n}</span>
                </button>
              ))}
            </div>
            <StudentsTable
              students={shownStudents}
              onRefresh={refetchStudents}
              onSelectionChange={(students) => setSelectedStudents(students as any)}
              selectedIds={selectedStudents.map((s: Student) => s.id)}
              canEdit={canManage}
            />
            </>
          )}
        </TabsContent>

        {/* Student Uploads Tab */}
        <TabsContent value="student-uploads" className="space-y-4">
          <Card className="border-slate-200">
            <CardHeader>
              <CardTitle>Student Uploads</CardTitle>
              <CardDescription>Download the template and upload a filled file.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button
                variant="outline"
                onClick={handleDownloadTemplate}
                className="w-full mb-4"
                disabled={downloadingTemplate}
              >
                {downloadingTemplate ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Downloading...
                  </>
                ) : (
                  <>
                    <DownloadCloud className="mr-2 h-4 w-4" />
                    Download Template
                  </>
                )}
              </Button>

              <label
                htmlFor="students-upload"
                className="w-full flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-lg p-6 cursor-pointer hover:border-blue-400 transition-colors"
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    setUploadFile(e.dataTransfer.files[0]);
                  }
                }}
              >
                <Input
                  id="students-upload"
                  type="file"
                  accept=".csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  onChange={handleUploadChange}
                  className="hidden"
                />
                <span className="text-slate-600">
                  Drag & drop your file here, or <span className="text-blue-600 underline">browse</span>
                </span>
                {uploadFile && <p className="text-sm mt-2">Selected: {uploadFile.name}</p>}
              </label>

              <Button
                onClick={handleUploadSubmit}
                disabled={uploading || !uploadFile}
                className="w-full"
              >
                {uploading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <UploadCloud className="mr-2 h-4 w-4" />
                    Upload
                  </>
                )}
              </Button>

              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  Accepted formats: XLSX. The server will process the uploaded file.
                </AlertDescription>
              </Alert>

              {uploadErrors.length > 0 && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <div>
                    <AlertDescription>
                      <strong>Validation errors:</strong>
                      <ul className="mt-2 list-disc list-inside text-sm text-red-700">
                        {uploadErrors.map((err, idx) => (
                          <li key={idx}>{err}</li>
                        ))}
                      </ul>
                    </AlertDescription>
                  </div>
                </Alert>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Create Student Tab */}
        <TabsContent value="create" className="space-y-4">
          <Card className="border-slate-200">
            <CardHeader>
              <CardTitle>Create New Student</CardTitle>
              <CardDescription>Add a new student to the system</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit(handleCreateStudent)} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Photo</Label>
                    <ImageUpload
                      kind="STUDENT_PHOTO"
                      value={avatarUrl}
                      onChange={setAvatarUrl}
                      size={64}
                      shape="circle"
                      placeholder={<span className="text-sm font-medium text-slate-500">{(firstNameValue?.[0] || "") + (lastNameValue?.[0] || "")}</span>}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="firstName">First Name</Label>
                    <Input
                      id="firstName"
                      placeholder="John"
                      {...register("firstName", {
                        required: "First name is required",
                        minLength: { value: 2, message: "First name must be at least 2 characters" },
                      })}
                    />
                    {errors.firstName && <p className="text-sm text-red-500">{errors.firstName.message}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="lastName">Last Name</Label>
                    <Input
                      id="lastName"
                      placeholder="Doe"
                      {...register("lastName", {
                        required: "Last name is required",
                        minLength: { value: 2, message: "Last name must be at least 2 characters" },
                      })}
                    />
                    {errors.lastName && <p className="text-sm text-red-500">{errors.lastName.message}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="john@student.test"
                      {...register("email", {
                        pattern: {
                          value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                          message: "Please enter a valid email address",
                        },
                      })}
                    />
                    {errors.email && <p className="text-sm text-red-500">{errors.email.message}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone</Label>
                    <Input
                      id="phone"
                      placeholder="0700000002"
                      {...register("phone")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="gender">Gender</Label>
                    <Controller
                      name="gender"
                      control={control}
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger>
                            <SelectValue placeholder="Select gender" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Male">Male</SelectItem>
                            <SelectItem value="Female">Female</SelectItem>
                            <SelectItem value="Other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="dateOfBirth">Date of Birth</Label>
                    <Input
                      id="dateOfBirth"
                      type="date"
                      {...register("dateOfBirth", {
                        required: "Date of birth is required",
                      })}
                    />
                    {errors.dateOfBirth && <p className="text-sm text-red-500">{errors.dateOfBirth.message}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="address">Address</Label>
                    <Input
                      id="address"
                      placeholder="123 Main Street, City"
                      {...register("address")}
                    />
                  </div>
                </div>

                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    Endpoint: POST /students?schoolId={schoolId}
                  </AlertDescription>
                </Alert>

                <Button type="submit" disabled={isSubmitting} className="w-full">
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Plus className="mr-2 h-4 w-4" />
                      Create Student
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Student Enrollments Tab */}
        <TabsContent value="enrollments" className="space-y-4">
          <Card className="border-slate-200">
            <CardHeader>
              <CardTitle>Enroll Students</CardTitle>
              <CardDescription>Select the academic year and classroom definition for enrollment</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Summary Card */}
              <Card className="border-blue-100 bg-blue-50">
                <CardContent className="pt-6">
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-blue-900">
                      Enrolling <span className="font-bold">{selectedStudents.length}</span> student(s)
                    </p>
                    <p className="text-sm text-blue-700">
                      Start Date: <span className="font-semibold">{new Date(enrollmentStartDate).toLocaleDateString()}</span>
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* Year and Definition Selection */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="year">Academic Year *</Label>
                  <Select value={selectedYear} onValueChange={handleYearChange} disabled={loadingYears}>
                    <SelectTrigger id="year">
                      <SelectValue placeholder={loadingYears ? "Loading..." : "Select academic year"} />
                    </SelectTrigger>
                    <SelectContent>
                      {years.map((year) => (
                        <SelectItem key={year.id} value={String(year.id)}>
                          {year.name || `Year ${year.id}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="definition">Classroom *</Label>
                  <Select value={selectedDefinition} onValueChange={setSelectedDefinition} disabled={!selectedYear || loadingDefinitions}>
                    <SelectTrigger id="definition">
                      <SelectValue placeholder={!selectedYear ? "Select a year first" : loadingDefinitions ? "Loading..." : "Select classroom definition"} />
                    </SelectTrigger>
                    <SelectContent>
                      {definitions.map((def) => (
                        <SelectItem key={def.id} value={String(def.id)}>
                          {def.name || `Definition ${def.id}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Selected Students List */}
              <div className="space-y-2">
                <Label>Selected Students ({selectedStudents.length})</Label>
                <div className="max-h-48 overflow-y-auto border rounded-lg p-4 bg-slate-50">
                  {selectedStudents.length > 0 ? (
                    <ul className="space-y-2">
                      {selectedStudents.map((student) => (
                        <li key={student.id} className="text-sm text-slate-700">
                          <span className="font-medium">{student.first_name} {student.last_name}</span>
                          <span className="text-slate-500"> ({student.student_no || student.reg_no})</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-slate-500">No students selected</p>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 justify-end">
                <Button
                  variant="outline"
                  onClick={() => {
                    setActiveStudentTab("students");
                    setSelectedYear("");
                    setSelectedDefinition("");
                  }}
                >
                  Back
                </Button>
                <Button
                  onClick={handleConfirmEnrollment}
                  disabled={bulkEnrolling || !selectedYear || !selectedDefinition}
                  className="bg-green-600 hover:bg-green-700"
                >
                  {bulkEnrolling ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Enrolling...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      Confirm Enrollment
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Student Enrollments View Tab */}
        <TabsContent value="student-enrollments" className="space-y-4">
          <Card className="border-slate-200">
            <CardHeader>
              {/* <CardTitle>Student Enrollments</CardTitle> */}
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Year and Definition Selection */}
              <form onSubmit={e => { e.preventDefault(); handleLoadViewYears(); }}>
                <div className="flex flex-row gap-4 items-end">
                  <div className="space-y-2 flex-1 min-w-0">
                    <Label htmlFor="viewYear">Academic Year *</Label>
                    <Select
                      value={viewYear}
                      onValueChange={setViewYear}
                      disabled={loadingViewYears}
                    >
                      <SelectTrigger id="viewYear">
                        <SelectValue placeholder="Select academic year" />
                      </SelectTrigger>
                      <SelectContent>
                        {structure?.years && structure.years.length > 0 ? (
                          structure.years.map(year => (
                            <SelectItem key={year.id} value={String(year.id)}>
                              {year.name || `Year ${year.id}`}
                              {year.status === "active" && (
                                <span className="ml-2 text-green-600 font-semibold">(Active)</span>
                              )}
                            </SelectItem>
                          ))
                        ) : (
                          <div className="px-4 py-2 text-sm text-gray-500">No academic years available</div>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 flex-1 min-w-0">
                    <Label htmlFor="viewDefinition">Classroom *</Label>
                    <Select
                      value={viewDefinition}
                      onValueChange={setViewDefinition}
                      disabled={loadingViewDefinitions}
                    >
                      <SelectTrigger id="viewDefinition">
                        <SelectValue placeholder="Select classroom definition" />
                      </SelectTrigger>
                      <SelectContent>
                        {structure?.definitionsOptions && structure.definitionsOptions.length > 0 ? (
                          structure.definitionsOptions.map(def => (
                            <SelectItem key={def.id} value={String(def.id)}>
                              {def.name || `Definition ${def.id}`}
                            </SelectItem>
                          ))
                        ) : (
                          <div className="px-4 py-2 text-sm text-gray-500">No classroom definitions available</div>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-end h-full">
                    <Button
                      type="button"
                      onClick={() => handleViewDefinitionChange(viewDefinition)}
                      disabled={!viewDefinition || loadingEnrolled}
                      className="bg-blue-600 hover:bg-blue-700"
                    >
                      {loadingEnrolled ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Loading...
                        </>
                      ) : (
                        <>Load Enrolled Students</>
                      )}
                    </Button>
                  </div>
                </div>
              </form>

              {/* Enrolled Students Table */}
              {loadingEnrolled && (
                <div className="mt-6 overflow-x-auto animate-pulse">
                  <table className="w-full text-left table-auto border-collapse">
                    <thead>
                      <tr className="bg-gray-100">
                        <th className="px-3 py-2 text-sm font-medium">Student Name</th>
                        <th className="px-3 py-2 text-sm font-medium">Student No</th>
                        <th className="px-3 py-2 text-sm font-medium">Reg No</th>
                        <th className="px-3 py-2 text-sm font-medium">Status</th>
                        <th className="px-3 py-2 text-sm font-medium">Enrolled Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...Array(6)].map((_, i) => (
                        <tr key={i} className="border-t">
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-3">
                              <div className="h-8 w-8 shrink-0 rounded-full bg-gray-200" />
                              <div className="h-4 bg-gray-200 rounded w-32" />
                            </div>
                          </td>
                          <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-24" /></td>
                          <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-16" /></td>
                          <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-20" /></td>
                          <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-20" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {!loadingEnrolled && isViewLoaded && enrolledStudents.length > 0 && (
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-900">
                      {isCurrentYear ? `In ${viewClassName} now` : `In ${viewClassName} during ${viewYearName}`}
                    </h3>
                    <p className="text-sm text-slate-500">
                      {isCurrentYear
                        ? `${enrolledStudents.length - leavers.length} in the class${leavers.length ? ` · ${leavers.length} left this year` : ""}`
                        : `${enrolledStudents.length} attended · shows where each student went next`}
                    </p>
                  </div>
                  {isCurrentYear && leavers.length > 0 && (
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                      <input type="checkbox" className="h-4 w-4 rounded" checked={showLeavers} onChange={(e) => setShowLeavers(e.target.checked)} />
                      Show students who've left
                    </label>
                  )}
                </div>
              )}
              {!loadingEnrolled && isViewLoaded && visibleEnrolled.length > 0 && (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left table-auto border-collapse">
                    <thead>
                      <tr className="bg-gray-100">
                        <th className="px-3 py-2 text-sm font-medium">Student Name</th>
                        <th className="px-3 py-2 text-sm font-medium">Student No</th>
                        <th className="px-3 py-2 text-sm font-medium">Reg No</th>
                        <th className="px-3 py-2 text-sm font-medium">{isCurrentYear ? "Status" : "Outcome"}</th>
                        <th className="px-3 py-2 text-sm font-medium">Enrolled Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleEnrolled.map((enrollment: any) => (
                        <tr key={enrollment.enrollmentId} className="border-t">
                          <td className="px-3 py-2 font-medium">
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100">
                                {enrollment.student?.avatarUrl ? (
                                  <OptimizedImage src={enrollment.student.avatarUrl} width={32} faces alt="" className="h-full w-full object-cover" />
                                ) : (
                                  <span className="text-xs font-bold text-slate-400">
                                    {enrollment.student?.firstName?.charAt(0)}
                                    {enrollment.student?.lastName?.charAt(0)}
                                  </span>
                                )}
                              </div>
                              <span>{enrollment.student?.firstName} {enrollment.student?.lastName}</span>
                            </div>
                          </td>
                          <td className="px-3 py-2">{enrollment.student?.studentNo || "-"}</td>
                          <td className="px-3 py-2">{enrollment.student?.regNo || "-"}</td>
                          <td className="px-3 py-2">
                            <OutcomeBadge outcome={enrollment.outcome} />
                          </td>
                          <td className="px-3 py-2">{enrollment.startDate ? new Date(enrollment.startDate).toLocaleDateString() : "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {!loadingEnrolled && isViewLoaded && enrolledStudents.length === 0 && (
                <EmptyState
                  icon={<Users className="h-8 w-8 text-slate-300" />}
                  title={`No students enrolled in ${viewClassName} for ${viewYearName}`}
                  text={
                    canManage
                      ? "To enroll students, open the Student Directory tab, select them and use Bulk Enroll."
                      : "A School Admin can enroll students into this class."
                  }
                />
              )}
              {!loadingEnrolled && !isViewLoaded && (
                <EmptyState
                  icon={<Users className="h-8 w-8 text-slate-300" />}
                  title="See who's in a class"
                  text="Choose an academic year and a classroom, then select Load Enrolled Students."
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Assessments View Tab */}
        <TabsContent value="assessments-view" className="space-y-4">
          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Select Academic Year</CardTitle>
            </CardHeader>
            <CardContent>
              {academicYears.length === 0 ? (
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    No academic years found. Please create an academic year first.
                  </AlertDescription>
                </Alert>
              ) : (
                <Select
                  value={selectedYearId?.toString() || ""}
                  onValueChange={(value: string) => setSelectedYearId(value)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select an academic year" />
                  </SelectTrigger>
                  <SelectContent>
                    {academicYears.map((year: AcademicYear) => (
                      <SelectItem key={year.id} value={year.id.toString()}>
                        {year.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </CardContent>
          </Card>

          {assessments.length === 0 ? (
            <Card className="border-slate-200">
              <CardContent className="pt-6">
                <div className="flex flex-col items-center justify-center min-h-[300px] text-center">
                  <AlertCircle className="h-8 w-8 text-slate-400 mb-4" />
                  <h3 className="text-lg font-semibold text-slate-900">No assessments yet</h3>
                  <p className="text-slate-500 max-w-sm mt-2">Create your first assessment to get started.</p>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-slate-200">
              <CardHeader>
                <CardTitle>All Assessments</CardTitle>
                <CardDescription>Total: {assessments.length} assessments</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Subject</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Max Score</TableHead>
                        <TableHead>Weight</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {assessments.map((assessment: Assessment) => {
                        const subject = assessmentSubjects.find((s: Subject) => s.id === assessment.subject_id);
                        return (
                          <TableRow key={assessment.id}>
                            <TableCell className="font-medium">{assessment.name}</TableCell>
                            <TableCell>{subject?.name || "-"}</TableCell>
                            <TableCell>{assessment.type}</TableCell>
                            <TableCell>{assessment.max_score}</TableCell>
                            <TableCell>{assessment.weight}</TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteAssessment(assessment.id)}
                                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Create Assessment Tab */}
        <TabsContent value="assessments-create" className="space-y-4">
          <Card className="border-slate-200">
            <CardHeader>
              <CardTitle>Create New Assessment</CardTitle>
              <CardDescription>Add a new assessment or exam</CardDescription>
            </CardHeader>
            <CardContent>
              {terms.length === 0 || assessmentSubjects.length === 0 ? (
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    Please create terms and subjects first before creating assessments.
                  </AlertDescription>
                </Alert>
              ) : (
                <form onSubmit={handleCreateAssessment} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="term">Term *</Label>
                      <Select value={assessmentForm.termId} onValueChange={(value: string) => setAssessmentForm({ ...assessmentForm, termId: value })}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a term" />
                        </SelectTrigger>
                        <SelectContent>
                          {terms.map((term: Term) => (
                            <SelectItem key={term.id} value={term.id}>
                              {term.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="subject">Subject *</Label>
                      <Select value={assessmentForm.subjectId} onValueChange={(value: string) => setAssessmentForm({ ...assessmentForm, subjectId: value })}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a subject" />
                        </SelectTrigger>
                        <SelectContent>
                          {assessmentSubjects.map((subject: Subject) => (
                            <SelectItem key={subject.id} value={subject.id}>
                              {subject.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="name">Assessment Name *</Label>
                    <Input
                      id="name"
                      placeholder="Mid-Term Exam"
                      value={assessmentForm.name}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAssessmentForm({ ...assessmentForm, name: e.target.value })}
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="type">Assessment Type *</Label>
                      <Select value={assessmentForm.type} onValueChange={(value: string) => setAssessmentForm({ ...assessmentForm, type: value })}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="exam">Exam</SelectItem>
                          <SelectItem value="test">Test</SelectItem>
                          <SelectItem value="quiz">Quiz</SelectItem>
                          <SelectItem value="homework">Homework</SelectItem>
                          <SelectItem value="project">Project</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="maxScore">Max Score *</Label>
                      <Input
                        id="maxScore"
                        type="number"
                        placeholder="100"
                        value={assessmentForm.maxScore}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAssessmentForm({ ...assessmentForm, maxScore: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="weight">Weight *</Label>
                      <Input
                        id="weight"
                        type="number"
                        placeholder="0.4"
                        step="0.1"
                        value={assessmentForm.weight}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAssessmentForm({ ...assessmentForm, weight: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="date">Assessment Date</Label>
                      <Input
                        id="date"
                        type="date"
                        value={assessmentForm.date}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAssessmentForm({ ...assessmentForm, date: e.target.value })}
                      />
                    </div>
                  </div>

                  <Button type="submit" disabled={assessmentLoading} className="w-full">
                    {assessmentLoading ? (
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
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </AppLayout>
  );
}

/** A friendly message where a list would be. */
function EmptyState({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="mt-6 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 px-6 py-12 text-center">
      <div className="mb-3">{icon}</div>
      <h3 className="font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>
    </div>
  );
}

/** Placeholder rows shaped like the Student Directory table while students load. */
function StudentsTableSkeleton() {
  return (
    <Card className="border-slate-200" aria-busy="true" aria-label="Loading students">
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-9 w-full sm:w-72" />
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full table-auto border-collapse text-left">
            <thead>
              <tr className="bg-gray-100">
                {["", "Student No", "Reg No", "Student Name", "Gender", "Class", "Birth Date", "Joined", ""].map((h, i) => (
                  <th key={i} className="px-3 py-2 text-sm font-medium text-slate-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 8 }).map((_, i) => (
                <tr key={i} className="border-t">
                  <td className="px-3 py-3"><Skeleton className="h-4 w-4" /></td>
                  <td className="px-3 py-3"><Skeleton className="h-4 w-16" /></td>
                  <td className="px-3 py-3"><Skeleton className="h-4 w-16" /></td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-8 w-8 rounded-full" />
                      <Skeleton className="h-4 w-32" />
                    </div>
                  </td>
                  <td className="px-3 py-3"><Skeleton className="h-4 w-12" /></td>
                  <td className="px-3 py-3"><Skeleton className="h-5 w-16 rounded-full" /></td>
                  <td className="px-3 py-3"><Skeleton className="h-4 w-20" /></td>
                  <td className="px-3 py-3"><Skeleton className="h-4 w-20" /></td>
                  <td className="px-3 py-3"><Skeleton className="ml-auto h-8 w-16" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

/** Where a student stands in the class: still in it, or what happened at the end of the year. */
function OutcomeBadge({ outcome }: { outcome?: { status: string; toClass: string | null; toYear: string | null } }) {
  const base = "px-2 py-1 rounded-full text-xs font-medium";
  switch (outcome?.status) {
    case "promoted":
      return <span className={`${base} bg-emerald-50 text-emerald-700`}>Promoted{outcome.toClass ? ` to ${outcome.toClass}` : ""}{outcome.toYear ? ` (${outcome.toYear})` : ""}</span>;
    case "retained":
      return <span className={`${base} bg-amber-50 text-amber-800`}>Repeats{outcome.toYear ? ` in ${outcome.toYear}` : ""}</span>;
    case "completed":
      return <span className={`${base} bg-indigo-50 text-indigo-700`}>Completed</span>;
    default:
      return <span className={`${base} bg-green-100 text-green-700`}>In class</span>;
  }
}
