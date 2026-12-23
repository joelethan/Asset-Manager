import { guardiansApi } from "@/lib/api";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/chat-stream";
import type { SmsStatus } from "@/lib/guardians";

export interface DirectoryStudentLink {
    id: string;
    relation?: string | null;
    is_primary?: boolean;
    student?: { id: string; first_name: string; last_name: string; student_no?: string | null; reg_no?: string | null; class_name?: string | null };
}

export interface DirectoryGuardian {
    id: string;
    first_name: string;
    last_name: string;
    email?: string | null;
    phone?: string | null;
    sms_opt_out?: boolean;
    sms_status: SmsStatus;
    students: DirectoryStudentLink[];
}

export interface DirectoryParams {
    page: number;
    pageSize: number;
    search?: string;
    classId?: string;
    studentId?: string;
    contact?: string;
    sort?: "asc" | "desc";
}

/** One page of guardians; the previous page stays on screen while the next loads. */
export function useGuardianDirectory(schoolId: string | undefined, params: DirectoryParams, enabled = true) {
    return useQuery({
        queryKey: ["guardians", schoolId, "directory", params],
        queryFn: async () => {
            const res = await guardiansApi.directory(schoolId!, params);
            if (!res.ok) throw new Error(await errorMessage(res, "Couldn't load guardians."));
            return (await res.json()) as { items: DirectoryGuardian[]; total: number; page: number; pageSize: number };
        },
        enabled: !!schoolId && enabled,
        placeholderData: keepPreviousData,
    });
}

export interface CoverageRow {
    id: string;
    name: string;
    student_no: string | null;
    className: string | null;
    guardians: { id: string; name: string }[];
}
export interface CoverageGroup {
    count: number;
    students: CoverageRow[];
}
export interface Coverage {
    totalStudents: number;
    noGuardian: CoverageGroup;
    noPrimary: CoverageGroup;
    primaryNoEmail: CoverageGroup;
}

/** Students no message can reach, for the whole school or one class */
export function useGuardianCoverage(schoolId: string | undefined, classId?: string) {
    return useQuery({
        queryKey: ["guardians", schoolId, "coverage", classId ?? null],
        queryFn: async () => {
            const res = await guardiansApi.coverage(schoolId!, classId);
            if (!res.ok) throw new Error(await errorMessage(res, "Couldn't check guardian contacts."));
            return (await res.json()) as Coverage;
        },
        enabled: !!schoolId,
    });
}

export function useGuardians(schoolId?: string) {
    return useQuery({
        queryKey: ["guardians", schoolId],
        queryFn: async () => {
            const res = await guardiansApi.getGuardians(schoolId!);
            if (!res.ok) throw new Error("Failed to fetch guardians");
            return res.json();
        },
        enabled: !!schoolId,
    });
}

export function useCreateGuardian() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ data }: { data: unknown }) => {
            const res = await guardiansApi.create(data);
            if (!res.ok) {
                const error = await res.json();
                throw new Error(error?.message || "Failed to create guardian");
            }
            return res.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["guardians"] });
        },
    });
}

export function useUpdateGuardian() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ guardianId, data }: { guardianId: string; data: unknown }) => {
            const res = await guardiansApi.update(guardianId, data);
            if (!res.ok) {
                const error = await res.json();
                throw new Error(error?.message || "Failed to update guardian");
            }
            return res.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["guardians"] });
        },
    });
}

export function useDeleteGuardian() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ guardianId }: { guardianId: string }) => {
            const res = await guardiansApi.delete(guardianId);
            if (!res.ok) {
                const error = await res.json();
                throw new Error(error?.message || "Failed to delete guardian");
            }
            return res.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["guardians"] });
        },
    });
}

export function useSetPrimaryGuardian() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ studentId, guardianId }: { studentId: string; guardianId: string }) => {
            const res = await guardiansApi.setPrimary(studentId, guardianId);
            if (!res.ok) {
                const error = await res.json();
                throw new Error(error?.message || "Failed to set primary guardian");
            }
            return res.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["guardians"] });
        },
    });
}