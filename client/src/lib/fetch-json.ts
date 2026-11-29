/** Await an apiClient response and return its JSON, throwing on a non-2xx status (so React Query sees an error). */
export async function fetchJson<T>(response: Promise<Response>): Promise<T> {
  const res = await response;
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json() as Promise<T>;
}

/**
 * Query options for pages that should show cached data instantly but always
 * refresh in the background when opened (overrides the app-wide staleTime: Infinity).
 */
export const REFRESH_ON_OPEN = {
  staleTime: 0,
  refetchOnMount: "always" as const,
};
