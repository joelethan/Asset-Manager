import { AppLayout } from "@/components/layout/AppLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStructure } from "@/context/StructureContext";
import { useTenant } from "@/context/TenantContext";
import { useSessionState } from "@/hooks/use-session-state";
import { useEffect } from "react";
import AssessmentMarks from "./ResultsManagement/AssessmentMarks";
import ClassroomResults from "./ResultsManagement/ClassroomResults";
import StudentResults from "./ResultsManagement/StudentResults";

const TABS = ["by-assessment", "by-student", "by-classroom"];

export default function ResultsManagement() {
    const { selectedTenant } = useTenant();
    const schoolId = selectedTenant?.id as string;
    const { structureSchoolId, fetchStructure } = useStructure();
    // Comes back to the tab you were on
    const [tab, setTab] = useSessionState(`atom:results:tab:${schoolId}`, "by-assessment");

    useEffect(() => {
        if (schoolId && structureSchoolId !== schoolId) fetchStructure(schoolId);
    }, [schoolId, structureSchoolId, fetchStructure]);

    return (
        <AppLayout
            title="Assessments & Grades"
            description="Enter and correct marks, and see results by student or class"
            breadcrumbs={[{ label: "Results Management" }]}
        >
            <Tabs value={TABS.includes(tab) ? tab : "by-assessment"} onValueChange={setTab} className="w-full">
                <TabsList className="flex w-full justify-start overflow-x-auto overflow-y-hidden md:grid md:grid-cols-3 border-b">
                    <TabsTrigger value="by-assessment">By Assessment</TabsTrigger>
                    <TabsTrigger value="by-student">By Student</TabsTrigger>
                    <TabsTrigger value="by-classroom">By Classroom</TabsTrigger>
                </TabsList>
                <TabsContent value="by-assessment">
                    <AssessmentMarks />
                </TabsContent>
                <TabsContent value="by-student">
                    <StudentResults />
                </TabsContent>
                <TabsContent value="by-classroom">
                    <ClassroomResults />
                </TabsContent>
            </Tabs>
        </AppLayout>
    );
}
