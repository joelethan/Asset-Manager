import { useState } from "react";
import { GraduationCap, Plus, Users } from "lucide-react";
import StudentsTable from "@/components/StudentsTable";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useStructure } from "@/context/StructureContext";
import { useStudentDirectory } from "@/hooks/use-students";
import type { Standing } from "@/lib/api";
import { AddStudentDialog } from "./AddStudentDialog";
import { BulkEnrollDialog } from "./BulkEnrollDialog";
import { type DirectoryStudent, EmptyState, StudentsTableSkeleton } from "./shared";

const FILTERS: [("ALL" | Standing), string][] = [
  ["ALL", "All"],
  ["IN_CLASS", "In a class"],
  ["NOT_ENROLLED", "Not enrolled yet"],
  ["COMPLETED", "Completed"],
  ["LEFT", "Left"],
];

/** Every student, filtered by where they stand; School Admins add students and enroll them. */
export function DirectoryTab({ schoolId, canManage }: { schoolId: string; canManage: boolean }) {
  const { structure } = useStructure();
  const { data, refetch, isLoading } = useStudentDirectory(schoolId);
  const [filter, setFilter] = useState<"ALL" | Standing>("ALL");
  const [selected, setSelected] = useState<DirectoryStudent[]>([]);
  const [adding, setAdding] = useState(false);
  const [enrolling, setEnrolling] = useState(false);

  const students: any[] = Array.isArray(data) ? data : (data?.data ?? []);
  const count = (st: Standing) => students.filter((x) => x.placement?.standing === st).length;
  const shown = filter === "ALL" ? students : students.filter((x) => x.placement?.standing === filter);

  const addButton = canManage ? (
    <Button onClick={() => setAdding(true)}>
      <Plus className="mr-1.5 h-4 w-4" /> Add student
    </Button>
  ) : null;

  return (
    <div className="space-y-4">
      {canManage && selected.length > 0 && (
        <Card className="border-blue-200 bg-blue-50">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex items-center gap-3">
              <Users className="h-5 w-5 text-blue-600" />
              <p className="font-semibold text-blue-900">
                {selected.length} student{selected.length === 1 ? "" : "s"} selected
              </p>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => setEnrolling(true)}>
                <GraduationCap className="mr-1.5 h-4 w-4" /> Enroll in a class
              </Button>
              <Button variant="outline" onClick={() => setSelected([])}>Clear</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {isLoading || (!data && !!schoolId) ? (
        <StudentsTableSkeleton />
      ) : students.length === 0 ? (
        <EmptyState
          icon={<Users className="h-8 w-8 text-slate-300" />}
          title="No students yet"
          text={canManage ? "Add a student, or upload many at once from Student Uploads." : "A School Admin hasn't added any students yet."}
          action={addButton}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter students">
              {FILTERS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={filter === key}
                  onClick={() => setFilter(key)}
                  className={`rounded-full border px-3 py-1 text-sm transition ${
                    filter === key ? "border-primary bg-primary text-primary-foreground" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  }`}
                >
                  {label} <span className={filter === key ? "opacity-80" : "text-slate-400"}>{key === "ALL" ? students.length : count(key)}</span>
                </button>
              ))}
            </div>
            {addButton}
          </div>
          <StudentsTable
            students={shown}
            onRefresh={refetch}
            onSelectionChange={(s) => setSelected(s as DirectoryStudent[])}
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
          onDone={async () => {
            setSelected([]);
            await refetch();
          }}
        />
      )}
    </div>
  );
}
