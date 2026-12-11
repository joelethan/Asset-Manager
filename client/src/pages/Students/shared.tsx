import type { ReactNode } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** A student as listed in the directory */
export interface DirectoryStudent {
  id: string;
  student_no: string;
  reg_no: string | null;
  first_name: string;
  last_name: string;
}

/** One date format everywhere in Students: "3 Apr 2012" (never the browser's own, e.g. 04/03/2012) */
export const fmtDay = (iso?: string | Date | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";

/** Today as YYYY-MM-DD (for date inputs) */
export const todayYmd = () => new Date().toISOString().slice(0, 10);

/** The school's current academic year: marked Active, else the one running today, else the latest. */
export function currentYearOf<T extends { id: string; status?: string; start_date: string; end_date: string }>(years: T[]): T | undefined {
  if (!years.length) return undefined;
  const now = Date.now();
  return (
    years.find((y) => y.status === "active") ??
    years.find((y) => +new Date(y.start_date) <= now && now <= +new Date(y.end_date)) ??
    [...years].sort((a, b) => +new Date(b.start_date) - +new Date(a.start_date))[0]
  );
}

/** A friendly message where a list would be. */
export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="mt-6 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <div className="mb-3">{icon}</div>
      <h3 className="font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/** Placeholder rows shaped like the Student Directory table while students load. */
export function StudentsTableSkeleton() {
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
export function OutcomeBadge({ outcome }: { outcome?: { status: string; toClass: string | null; toYear: string | null } }) {
  const base = "px-2 py-1 rounded-full text-xs font-medium";
  switch (outcome?.status) {
    case "promoted":
      return <span className={`${base} bg-emerald-50 text-emerald-700`}>Promoted{outcome.toClass ? ` to ${outcome.toClass}` : ""}{outcome.toYear ? ` (${outcome.toYear})` : ""}</span>;
    case "retained":
      return <span className={`${base} bg-amber-50 text-amber-800`}>Repeats{outcome.toYear ? ` in ${outcome.toYear}` : ""}</span>;
    case "completed":
      return <span className={`${base} bg-indigo-50 text-indigo-700`}>Completed</span>;
    case "withdrawn":
      return <span className={`${base} bg-slate-100 text-slate-600`}>Left the school</span>;
    default:
      return <span className={`${base} bg-green-100 text-green-700`}>In class</span>;
  }
}
