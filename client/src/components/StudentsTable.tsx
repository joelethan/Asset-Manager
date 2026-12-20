import { Button } from "@/components/ui/button";
import { useStructure } from "@/context/StructureContext";
import { fmtDay } from "@/pages/Students/shared";
import { requestStudentEdit } from "@/lib/student-edit-request";
import { useUrlTab } from "@/hooks/use-url-tab";
import type { StudentPlacement } from "@/lib/api";
import { OptimizedImage } from "@/components/common/OptimizedImage";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DollarSign, Download, Edit2, Eye, RefreshCw } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";

type Student = {
  id: string;
  student_no?: string;
  reg_no?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  gender?: string;
  status?: string;
  date_of_birth?: string;
  avatar_url?: string;
  created_at?: string;
  /** From the directory: where they stand now */
  placement?: StudentPlacement;
};

export default function StudentsTable({
  students,
  onRefresh,
  onSelectionChange,
  selectedIds: propSelectedIds,
  canEdit = true,
  refreshing = false,
}: {
  students: Student[];
  /** True while the list is being reloaded: the Refresh button spins and is disabled */
  refreshing?: boolean;
  onRefresh?: () => void;
  onSelectionChange?: (selectedStudents: Student[]) => void;
  selectedIds?: string[];
  /** False hides edit actions (teachers and bursars can only view). */
  canEdit?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  /** Checkboxes only where selecting does something (e.g. To enroll) */
  const selectable = !!onSelectionChange;

  // Keep internal selection in sync with external prop when provided
  useEffect(() => {
    if (!propSelectedIds) return;
    setSelectedIds(new Set(propSelectedIds));
  }, [propSelectedIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) =>
      [s.student_no, s.reg_no, s.first_name, s.last_name, s.email, s.phone]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q))
    );
  }, [students, search]);

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const start = (page - 1) * perPage;
  const pageItems = filtered.slice(start, start + perPage);

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      const newSelected = new Set(selectedIds);
      pageItems.forEach((s: Student) => newSelected.add(s.id));
      setSelectedIds(newSelected);
      const selectedStudents = students.filter((s) => newSelected.has(s.id));
      onSelectionChange?.(selectedStudents);
    } else {
      const newSelected = new Set(selectedIds);
      pageItems.forEach((s: Student) => newSelected.delete(s.id));
      setSelectedIds(newSelected);
      const selectedStudents = students.filter((s) => newSelected.has(s.id));
      onSelectionChange?.(selectedStudents);
    }
  };

  const handleSelectRow = (studentId: string, checked: boolean) => {
    const newSelected = new Set(selectedIds);
    if (checked) {
      newSelected.add(studentId);
    } else {
      newSelected.delete(studentId);
    }
    setSelectedIds(newSelected);
    const selectedStudents = students.filter((s) => newSelected.has(s.id));
    onSelectionChange?.(selectedStudents);
  };

  const isAllPageSelected = pageItems.length > 0 && pageItems.every((s: Student) => selectedIds.has(s.id));
  const isPartialSelected = pageItems.some((s: Student) => selectedIds.has(s.id)) && !isAllPageSelected;

  const exportCSV = () => {
    const headers = ["student_no", "reg_no", "first_name", "last_name", "email", "phone", "gender", "status", "date_of_birth", "created_at"];
    const rows = [headers.join(",")].concat(
      students.map((s) =>
        headers.map((h) => {
          const v = (s as any)[h] ?? "";
          return `"${String(v).replace(/"/g, '""')}"`;
        }).join(",")
      )
    );
    const csv = rows.join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `students-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const { setStudentDetails } = useStructure();
  // The Students page keeps its tab in the URL (?tab=...), so switching goes through it too
  const [, openTab] = useUrlTab(["view-student"], "view-student");
  /** Open the student on the Student Details tab (it loads them) */
  const handleViewStudent = (studentNo: string) => {
    if (!studentNo) return;
    setStudentDetails({ identity: studentNo, details: null, loading: false });
    openTab("view-student");
  };
  return (
    <Card className="border-slate-200">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          {/* <CardTitle>All Students</CardTitle> */}
          <CardDescription>Total: {students.length} students</CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Input
            placeholder="Search by name, reg or student no"
            value={search}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setSearch(e.target.value); setPage(1); }}
            className="max-w-sm"
          />
          <Select value={String(perPage)} onValueChange={(v: string) => { setPerPage(Number(v)); setPage(1); }}>
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="5">5 / page</SelectItem>
              <SelectItem value="10">10 / page</SelectItem>
              <SelectItem value="25">25 / page</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="ghost" onClick={() => onRefresh?.()} disabled={refreshing} aria-busy={refreshing}>
            <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> {refreshing ? "Refreshing…" : "Refresh"}
          </Button>
          {/* <Button onClick={exportCSV}>
            <Download className="mr-2 h-4 w-4" /> Export
          </Button> */}
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-left table-auto border-collapse">
            <thead>
              <tr className="bg-gray-100">
                {selectable && <th className="px-3 py-2 text-sm font-medium w-12">
                  <input
                    type="checkbox"
                    checked={isAllPageSelected}
                    ref={el => {
                      if (el) el.indeterminate = isPartialSelected;
                    }}
                    onChange={e => handleSelectAll(e.target.checked)}
                    aria-label="Select all students on page"
                    className="form-checkbox h-4 w-4 text-blue-600 rounded"
                  />
                </th>}
                <th className="px-3 py-2 text-sm font-medium">Student No</th>
                <th className="px-3 py-2 text-sm font-medium">Reg No</th>
                <th className="px-3 py-2 text-sm font-medium">Student Name</th>
                <th className="px-3 py-2 text-sm font-medium">Gender</th>
                <th className="px-3 py-2 text-sm font-medium">Class</th>
                <th className="px-3 py-2 text-sm font-medium">Birth Date</th>
                <th className="px-3 py-2 text-sm font-medium">Joined</th>
                <th className="px-3 py-2 text-sm font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((s: Student) => (
                <tr key={s.id} className="border-t">
                  {selectable && <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(s.id)}
                      onChange={e => handleSelectRow(s.id, e.target.checked)}
                      aria-label={`Select ${s.first_name} ${s.last_name}`}
                      className="form-checkbox h-4 w-4 text-blue-600 rounded"
                    />
                  </td>}
                  <td className="px-3 text-sm font-medium">{s.student_no || "-"}</td>
                  <td className="px-3 text-sm font-medium">{s.reg_no || "-"}</td>
                  <td className="px-3 text-sm font-medium">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden">
                        {s.avatar_url ? (
                          <OptimizedImage src={s.avatar_url} width={32} faces alt="" className="w-full h-full object-cover rounded-full" />
                        ) : (
                          <span className="text-slate-400 font-bold">
                            {s.first_name?.charAt(0)}
                            {s.last_name?.charAt(0)}
                          </span>
                        )}
                      </div>
                      <span>{`${s.first_name || ""} ${s.last_name || ""}`}</span>
                    </div>
                  </td>
                  <td className="px-3 text-sm font-medium">{s.gender || "-"}</td>
                  <td className="px-3 text-sm">
                    <StandingBadge placement={s.placement} />
                  </td>
                  <td className="px-3 text-sm font-medium">{fmtDay(s.date_of_birth)}</td>
                  <td className="px-3 text-sm font-medium">{fmtDay(s.created_at)}</td>
                  <td className="px-3 text-right space-x-2 flex justify-end">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="hover:bg-slate-100 text-blue-600 hover:text-blue-700"
                      aria-label="View student"
                      onClick={() => handleViewStudent(s.student_no || "")}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="hover:bg-slate-100 text-blue-600 hover:text-blue-700"
                        aria-label="Edit student"
                        onClick={() => {
                          // Opens the student's details with the edit form ready
                          requestStudentEdit(s.student_no || "");
                          handleViewStudent(s.student_no || "");
                        }}
                      >
                        <Edit2 className="h-4 w-4" />
                      </Button>
                    )}
                    {/* <Button size="sm" variant="ghost" className="hover:bg-slate-100 text-green-600 hover:text-green-700" aria-label="Student fees">
                      <DollarSign className="h-4 w-4" />
                    </Button> */}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <div className="text-sm text-slate-500">Showing {start + 1}–{Math.min(start + perPage, total)} of {total} entries</div>
          <div className="flex items-center gap-2">
            <Button variant="outline" disabled={page === 1} onClick={() => setPage((p: number) => Math.max(1, p - 1))}>Prev</Button>
            <div className="px-2">{page} / {totalPages}</div>
            <Button variant="outline" disabled={page >= totalPages} onClick={() => setPage((p: number) => Math.min(totalPages, p + 1))}>Next</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/** Current class, or why they're not in one */
function StandingBadge({ placement }: { placement?: StudentPlacement }) {
  const base = "inline-block rounded-md px-2 py-1 text-xs font-medium";
  if (!placement) return <span className="text-slate-400">—</span>;
  switch (placement.standing) {
    case "IN_CLASS":
      return (
        <span className={`${base} bg-green-100 text-green-700`} title={placement.yearName ?? undefined}>
          {placement.className}
          {placement.yearName ? <span className="font-normal opacity-70"> · {placement.yearName}</span> : null}
        </span>
      );
    case "COMPLETED":
      return <span className={`${base} bg-indigo-50 text-indigo-700`}>Completed {placement.className}</span>;
    case "LEFT":
      return <span className={`${base} bg-slate-100 text-slate-600`}>Left{placement.className ? ` (was ${placement.className})` : ""}</span>;
    default:
      return <span className={`${base} bg-amber-50 text-amber-800`}>Not enrolled yet</span>;
  }
}
