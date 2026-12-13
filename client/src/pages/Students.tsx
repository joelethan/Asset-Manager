import { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStructure } from "@/context/StructureContext";
import { useCurrentRole, useTenant } from "@/context/TenantContext";
import { canManageSchoolSetup } from "@/lib/roles";
import { useStudentDirectory } from "@/hooks/use-students";
import { DirectoryTab } from "./Students/DirectoryTab";
import { EnrollmentsTab } from "./Students/EnrollmentsTab";
import { ToEnrollTab } from "./Students/ToEnrollTab";
import { UploadsTab } from "./Students/UploadsTab";
import ViewStudent from "./Students/ViewStudent";

/**
 * Students: those waiting for a class (add, enroll), the directory (students who are or were in a
 * class), uploads (School Admins), who's in each class, and one student's details.
 */
export default function Students() {
  // Teachers and bursars can view students but not add, upload or enroll them
  const canManage = canManageSchoolSetup(useCurrentRole());
  const { selectedTenant } = useTenant();
  const schoolId = selectedTenant?.id as string;
  const { structure, structureSchoolId, fetchStructure, activeStudentTab, setActiveStudentTab } = useStructure();

  // Years and classes for this school (also after switching school)
  useEffect(() => {
    if (schoolId && (!structure || structureSchoolId !== schoolId)) fetchStructure(schoolId);
  }, [schoolId, structure, structureSchoolId, fetchStructure]);

  const tabs = ["to-enroll", "students", ...(canManage ? ["student-uploads"] : []), "student-enrollments", "view-student"];
  const tab = tabs.includes(activeStudentTab) ? activeStudentTab : "students";

  // How many are waiting for a class (badge on the To enroll tab); shares the directory's cached query
  const { data: directory } = useStudentDirectory(schoolId);
  const everyone: any[] = Array.isArray(directory) ? directory : (directory?.data ?? []);
  const waiting = everyone.filter((s) => s.placement?.standing === "NOT_ENROLLED").length;

  // After an upload: To enroll with the new students ticked
  const [preselect, setPreselect] = useState<{ ids: string[]; at: number } | null>(null);
  const enrollUploaded = (ids: string[]) => {
    setPreselect({ ids, at: Date.now() });
    setActiveStudentTab("to-enroll");
  };

  // "View class" after enrolling: open Student Enrollments on that year and class
  const [enrollFocus, setEnrollFocus] = useState<{ yearId: string; classId: string; at: number } | null>(null);
  const viewClass = (yearId: string, classId: string) => {
    setEnrollFocus({ yearId, classId, at: Date.now() });
    setActiveStudentTab("student-enrollments");
  };

  return (
    <AppLayout title="Students" description="Manage students and their enrollments" breadcrumbs={[{ label: "Students" }]}>
      <Tabs value={tab} onValueChange={setActiveStudentTab} className="w-full">
        <TabsList className={`flex w-full justify-start overflow-x-auto overflow-y-hidden md:grid border-b ${canManage ? "md:grid-cols-5" : "md:grid-cols-4"}`}>
          <TabsTrigger value="to-enroll" className="gap-2">
            To enroll
            {waiting > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{waiting}</span>
            )}
          </TabsTrigger>
          <TabsTrigger value="students">Student Directory</TabsTrigger>
          {canManage && <TabsTrigger value="student-uploads">Student Uploads</TabsTrigger>}
          <TabsTrigger value="student-enrollments">Student Enrollments</TabsTrigger>
          <TabsTrigger value="view-student">Student Details</TabsTrigger>
        </TabsList>

        <TabsContent value="to-enroll" className="space-y-4">
          <ToEnrollTab schoolId={schoolId} canManage={canManage} onViewClass={viewClass} preselect={preselect} />
        </TabsContent>
        <TabsContent value="students" className="space-y-4">
          <DirectoryTab schoolId={schoolId} canManage={canManage} onGoToEnroll={() => setActiveStudentTab("to-enroll")} />
        </TabsContent>
        {canManage && (
          <TabsContent value="student-uploads" className="space-y-4">
            <UploadsTab schoolId={schoolId} onEnrollUploaded={enrollUploaded} />
          </TabsContent>
        )}
        <TabsContent value="student-enrollments" className="space-y-4">
          <EnrollmentsTab
            schoolId={schoolId}
            canManage={canManage}
            focus={enrollFocus}
            onEnrollStudents={() => setActiveStudentTab("to-enroll")}
          />
        </TabsContent>
        <TabsContent value="view-student" className="space-y-4">
          <ViewStudent />
        </TabsContent>
      </Tabs>
    </AppLayout>
  );
}
