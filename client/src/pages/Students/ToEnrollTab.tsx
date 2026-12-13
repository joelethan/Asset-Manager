import { useEffect, useState } from "react";
import { CheckCircle2, GraduationCap, Plus, UserPlus, Users, X } from "lucide-react";
import StudentsTable from "@/components/StudentsTable";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useStructure } from "@/context/StructureContext";
import { useStudentDirectory } from "@/hooks/use-students";
import { AddStudentDialog } from "./AddStudentDialog";
import { BulkEnrollDialog, type EnrollResult } from "./BulkEnrollDialog";
import { type DirectoryStudent, EmptyState, StudentsTableSkeleton } from "./shared";

/**
 * Students who aren't in a class yet: new students and uploads land here. School Admins pick
 * students and put them into a class; once enrolled they move to the Student Directory.
 */
export function ToEnrollTab({
  schoolId,
  canManage,
  onViewClass,
  preselect,
}: {
  schoolId: string;
  canManage: boolean;
  /** Students to tick on arrival (e.g. the ones just uploaded) */
  preselect?: { ids: string[]; at: number } | null;
  /** Open Student Enrollments on the class the students just joined */
  onViewClass: (yearId: string, classId: string) => void;
}) {
  const { structure } = useStructure();
  const { data, refetch, isLoading, isFetching } = useStudentDirectory(schoolId);
  // Opening the tab asks the server again in the background (the list stays on screen meanwhile)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (schoolId) void refetch(); }, [schoolId]);
  const [selected, setSelected] = useState<DirectoryStudent[]>([]);
  const [adding, setAdding] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [done, setDone] = useState<EnrollResult | null>(null);

  const all: any[] = Array.isArray(data) ? data : (data?.data ?? []);
  const waiting = all.filter((s: any) => s.placement?.standing === "NOT_ENROLLED");
  // Tick the students we were sent here with (once the list has them)
  useEffect(() => {
    if (!preselect?.ids.length) return;
    const ids = new Set(preselect.ids);
    setSelected(waiting.filter((s: any) => ids.has(s.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselect, waiting.length]);

  const noClasses = ((structure?.definitionsOptions ?? []) as any[]).filter((c) => !c.is_archived).length === 0;

  const addButton = canManage ? (
    <Button variant="outline" onClick={() => setAdding(true)}>
      <Plus className="mr-1.5 h-4 w-4" /> Add student
    </Button>
  ) : null;

  return (
    <div className="space-y-4">
      {done && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {done.count} student{done.count === 1 ? "" : "s"} enrolled in <b>{done.className}</b> for {done.yearName}.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => onViewClass(done.yearId, done.classId)}>
              View {done.className}
            </Button>
            <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Dismiss" onClick={() => setDone(null)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {canManage && selected.length > 0 && (
        <Card className="sticky top-16 z-[5] border-blue-200 bg-blue-50">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex items-center gap-3">
              <Users className="h-5 w-5 text-blue-600" />
              <p className="font-semibold text-blue-900">
                {selected.length} student{selected.length === 1 ? "" : "s"} selected
              </p>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => setEnrolling(true)} disabled={noClasses} title={noClasses ? "Create a class first, on the Classes page" : undefined}>
                <GraduationCap className="mr-1.5 h-4 w-4" /> Enroll in a class
              </Button>
              <Button variant="outline" onClick={() => setSelected([])}>Clear</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {isLoading || (!data && !!schoolId) ? (
        <StudentsTableSkeleton />
      ) : waiting.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-8 w-8 text-green-400" />}
          title={all.length === 0 ? "No students yet" : "Everyone is in a class"}
          text={
            all.length === 0
              ? canManage
                ? "Add a student, or upload many at once from Student Uploads. New students wait here until you enroll them."
                : "A School Admin hasn't added any students yet."
              : "New students, and students you upload, wait here until they're enrolled in a class."
          }
          action={addButton}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <UserPlus className="h-4 w-4 text-slate-400" />
              {canManage
                ? `${waiting.length} student${waiting.length === 1 ? " is" : "s are"} waiting for a class. Tick the students, then choose Enroll in a class.`
                : `${waiting.length} student${waiting.length === 1 ? " is" : "s are"} waiting for a School Admin to put them in a class.`}
            </div>
            {addButton}
          </div>
          {noClasses && canManage && (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
              Your school has no classes yet. Create them on the Classes page, then come back to enroll students.
            </p>
          )}
          <StudentsTable
            students={waiting}
            onRefresh={refetch}
            refreshing={isFetching}
            onSelectionChange={canManage ? (s) => setSelected(s as DirectoryStudent[]) : undefined}
            selectedIds={selected.map((s) => s.id)}
            canEdit={canManage}
          />
        </>
      )}

      {adding && <AddStudentDialog schoolId={schoolId} onClose={() => setAdding(false)} />}
      {enrolling && (
        <BulkEnrollDialog
          schoolId={schoolId}
          students={selected}
          years={(structure?.years ?? []) as any}
          classes={(structure?.definitionsOptions ?? []) as any}
          onClose={() => setEnrolling(false)}
          onDone={async (result) => {
            // Close first: clearing the selection while the dialog is open made it flash "0 students"
            setEnrolling(false);
            setSelected([]);
            setDone(result);
            await refetch();
          }}
        />
      )}
    </div>
  );
}
