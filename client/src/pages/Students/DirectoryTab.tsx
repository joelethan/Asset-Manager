import { useEffect, useState } from "react";
import { ArrowRight, UserPlus, Users } from "lucide-react";
import StudentsTable from "@/components/StudentsTable";
import { Button } from "@/components/ui/button";
import { useStudentDirectory } from "@/hooks/use-students";
import type { Standing } from "@/lib/api";
import { EmptyState, StudentsTableSkeleton } from "./shared";

/** Students who have been in a class. Students not enrolled yet are on the To enroll tab. */
type DirectoryFilter = "ALL" | Exclude<Standing, "NOT_ENROLLED">;
const FILTERS: [DirectoryFilter, string][] = [
  ["ALL", "All"],
  ["IN_CLASS", "In a class"],
  ["COMPLETED", "Completed"],
  ["LEFT", "Left"],
];

/** Students who are, or have been, in a class: view, search and edit. Enrolling happens on To enroll. */
export function DirectoryTab({
  schoolId,
  canManage,
  onGoToEnroll,
}: {
  schoolId: string;
  canManage: boolean;
  /** Open the To enroll tab */
  onGoToEnroll: () => void;
}) {
  const { data, refetch, isLoading, isFetching } = useStudentDirectory(schoolId);
  // Opening the tab asks the server again in the background (the list stays on screen meanwhile)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (schoolId) void refetch(); }, [schoolId]);
  const [filter, setFilter] = useState<DirectoryFilter>("ALL");

  const everyone: any[] = Array.isArray(data) ? data : (data?.data ?? []);
  const waiting = everyone.filter((x) => x.placement?.standing === "NOT_ENROLLED").length;
  const students = everyone.filter((x) => x.placement?.standing !== "NOT_ENROLLED");
  const count = (st: Standing) => students.filter((x) => x.placement?.standing === st).length;
  const shown = filter === "ALL" ? students : students.filter((x) => x.placement?.standing === filter);

  const waitingNote =
    waiting > 0 ? (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-900">
        <span className="flex items-center gap-2">
          <UserPlus className="h-4 w-4" />
          {waiting} student{waiting === 1 ? " isn't" : "s aren't"} in a class yet.
        </span>
        <Button size="sm" variant="outline" onClick={onGoToEnroll}>
          {canManage ? "Enroll them" : "See who"} <ArrowRight className="ml-1.5 h-4 w-4" />
        </Button>
      </div>
    ) : null;

  return (
    <div className="space-y-4">
      {isLoading || (!data && !!schoolId) ? (
        <StudentsTableSkeleton />
      ) : students.length === 0 ? (
        <>
          {waitingNote}
          <EmptyState
            icon={<Users className="h-8 w-8 text-slate-300" />}
            title="No students in a class yet"
            text={
              waiting > 0
                ? "Students appear here once they're enrolled in a class."
                : canManage
                  ? "Add students on the To enroll tab, or upload many at once from Student Uploads."
                  : "A School Admin hasn't added any students yet."
            }
          />
        </>
      ) : (
        <>
          {waitingNote}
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
          <StudentsTable students={shown} onRefresh={refetch} refreshing={isFetching} canEdit={canManage} />
        </>
      )}
    </div>
  );
}
