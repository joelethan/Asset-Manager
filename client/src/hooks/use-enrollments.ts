import { useMutation, useQueryClient } from "@tanstack/react-query";
import { enrollmentsApi } from "@/lib/api";

export function useEnrollStudent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ definitionId, schoolId, payload }: { definitionId: string; schoolId: string; payload: unknown }) => {
      const res = await enrollmentsApi.create(definitionId, schoolId, payload);
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error?.message || "Failed to enroll student");
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      // Invalidate both enrollments for the academic year and the list of students (so UI refreshes)
      queryClient.invalidateQueries({ queryKey: ["students", variables.schoolId] });
      queryClient.invalidateQueries({ queryKey: ["enrollments"] });
    },
  });
}

export function useDeleteEnrollment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ enrollmentId }: { enrollmentId: string }) => {
      const res = await enrollmentsApi.delete(enrollmentId);
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error?.message || "Failed to delete enrollment");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["enrollments"] });
    },
  });
}
