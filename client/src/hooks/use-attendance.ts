import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { attendanceApi, type AttendanceStatus } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";

export interface RegisterStudent {
  studentId: string;
  name: string;
  regNo: string;
  status: AttendanceStatus | null;
  note: string | null;
}

export interface Register {
  classId: string;
  className: string;
  date: string;
  /** Changes whenever the register is saved; sent back on save so stale saves are refused */
  version: string | null;
  yearId: string;
  term: { id: string; name: string };
  taken: { by: string | null; at: string; updatedBy: string | null; updatedAt: string | null } | null;
  canEdit: boolean;
  students: RegisterStudent[];
}

export interface AttendanceTotals {
  days: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  rate: number | null;
}

export interface SummaryRow extends AttendanceTotals {
  studentId: string;
  name: string;
  regNo: string;
}

async function json<T>(res: Response, fallback: string): Promise<T> {
  if (!res.ok) throw new Error(await errorMessage(res, fallback));
  return res.json();
}

export function useRegister(schoolId?: string, classId?: string, date?: string) {
  return useQuery({
    queryKey: ["attendance", "register", schoolId, classId, date],
    enabled: !!schoolId && !!classId && !!date,
    retry: false,
    queryFn: async () => json<Register>(await attendanceApi.register(schoolId!, classId!, date!), "Couldn't load the register."),
  });
}

export function useSaveRegister(schoolId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Parameters<typeof attendanceApi.saveRegister>[1]) => {
      const res = await attendanceApi.saveRegister(schoolId!, body);
      if (res.status === 409) {
        // Someone else saved it since it was loaded: show theirs (the message says to redo yours)
        qc.invalidateQueries({ queryKey: ["attendance", "register", schoolId, body.classId, body.date] });
      }
      return json<Register>(res, "Couldn't save the register.");
    },
    onSuccess: (reg) => {
      qc.setQueryData(["attendance", "register", schoolId, reg.classId, reg.date], reg);
      // Reports and the dashboard now count this day
      qc.invalidateQueries({ queryKey: ["attendance"], predicate: (q) => q.queryKey[1] !== "register" });
    },
  });
}

export function useAttendanceSummary(schoolId?: string, yearId?: string, classId?: string, termId?: string) {
  return useQuery({
    queryKey: ["attendance", "summary", schoolId, yearId, classId, termId ?? ""],
    enabled: !!schoolId && !!yearId && !!classId,
    queryFn: async () =>
      json<{ registersTaken: number; students: SummaryRow[] }>(
        await attendanceApi.summary(schoolId!, { yearId: yearId!, classId: classId!, termId }),
        "Couldn't load the attendance report.",
      ),
  });
}

export interface StudentAttendance extends AttendanceTotals {
  marks: { date: string; className: string; status: AttendanceStatus; note: string | null }[];
}

export function useStudentAttendance(schoolId?: string, studentId?: string, yearId?: string, termId?: string) {
  return useQuery({
    queryKey: ["attendance", "student", schoolId, studentId, yearId, termId ?? ""],
    enabled: !!schoolId && !!studentId && !!yearId,
    queryFn: async () =>
      json<StudentAttendance>(await attendanceApi.student(schoolId!, studentId!, { yearId: yearId!, termId }), "Couldn't load attendance."),
  });
}

export interface AttendanceOverview extends AttendanceTotals {
  date: string;
  /** The term today falls in; null in a holiday */
  term: { id: string; name: string } | null;
  classesTaken: number;
  classesTotal: number;
  /** False at weekends and in holidays: registers may be taken, but none is chased */
  registersExpected: boolean;
  notTaken: { id: string; name: string }[];
}

export function useAttendanceOverview(schoolId?: string, enabled = true) {
  return useQuery({
    queryKey: ["attendance", "overview", schoolId],
    enabled: enabled && !!schoolId,
    queryFn: async () => json<AttendanceOverview>(await attendanceApi.overview(schoolId!), "Couldn't load today's attendance."),
  });
}
