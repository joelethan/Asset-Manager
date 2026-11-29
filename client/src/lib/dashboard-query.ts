export type DashboardSection = "summary" | "finance" | "students";

/**
 * Query options for one dashboard section. School, year and term are all in
 * the key, so changing scope never shows cached data from another selection;
 * placeholder data is only reused while refreshing the same scope.
 */
export function getDashboardQueryOptions<TData>(
  schoolId: string,
  section: DashboardSection,
  scope: { yearId?: string; termId?: string },
  queryFn: () => Promise<TData>,
) {
  const key = ["dashboard", schoolId, section, scope.yearId ?? "", scope.termId ?? ""] as const;
  return {
    queryKey: key,
    enabled: !!schoolId,
    staleTime: 30_000,
    refetchOnMount: true,
    placeholderData: (previousData: TData | undefined, previousQuery?: { queryKey: readonly unknown[] }) =>
      previousQuery && JSON.stringify(previousQuery.queryKey) === JSON.stringify(key) ? previousData : undefined,
    queryFn,
  } as const;
}
