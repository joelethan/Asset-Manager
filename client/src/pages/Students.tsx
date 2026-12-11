import { useEffect } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStructure } from "@/context/StructureContext";
import { useCurrentRole, useTenant } from "@/context/TenantContext";
import { canManageSchoolSetup } from "@/lib/roles";
import { DirectoryTab } from "./Students/DirectoryTab";
import { EnrollmentsTab } from "./Students/EnrollmentsTab";
import { UploadsTab } from "./Students/UploadsTab";
import ViewStudent from "./Students/ViewStudent";

/**
 * Students: the directory (everyone, add, enroll), uploads (School Admins), who's in each class,
 * and one student's details.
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

  const tabs = ["students", ...(canManage ? ["student-uploads"] : []), "student-enrollments", "view-student"];
  const tab = tabs.includes(activeStudentTab) ? activeStudentTab : "students";

  return (
    <AppLayout title="Students" description="Manage students and their enrollments" breadcrumbs={[{ label: "Students" }]}>
      <Tabs value={tab} onValueChange={setActiveStudentTab} className="w-full">
        <TabsList className={`grid w-full border-b ${canManage ? "grid-cols-4" : "grid-cols-3"}`}>
          <TabsTrigger value="students">Student Directory</TabsTrigger>
          {canManage && <TabsTrigger value="student-uploads">Student Uploads</TabsTrigger>}
          <TabsTrigger value="student-enrollments">Student Enrollments</TabsTrigger>
          <TabsTrigger value="view-student">Student Details</TabsTrigger>
        </TabsList>

        <TabsContent value="students" className="space-y-4">
          <DirectoryTab schoolId={schoolId} canManage={canManage} />
        </TabsContent>
        {canManage && (
          <TabsContent value="student-uploads" className="space-y-4">
            <UploadsTab schoolId={schoolId} />
          </TabsContent>
        )}
        <TabsContent value="student-enrollments" className="space-y-4">
          <EnrollmentsTab schoolId={schoolId} canManage={canManage} />
        </TabsContent>
        <TabsContent value="view-student" className="space-y-4">
          <ViewStudent />
        </TabsContent>
      </Tabs>
    </AppLayout>
  );
}
