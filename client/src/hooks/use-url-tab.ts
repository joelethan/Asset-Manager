import { useCallback } from "react";
import { useLocation, useSearch } from "wouter";

/**
 * Keeps a page's active tab in the URL (`?tab=...`), so a reload or a shared link opens the
 * same tab. An unknown or missing tab falls back to `fallback`. Switching tabs replaces the
 * history entry, so Back leaves the page instead of stepping through its tabs.
 */
export function useUrlTab<T extends string>(
  tabs: readonly T[],
  fallback: T,
  param = "tab",
): [T, (next: string) => void] {
  const search = useSearch();
  const [location, navigate] = useLocation();
  const current = new URLSearchParams(search).get(param);
  const tab = tabs.includes(current as T) ? (current as T) : fallback;

  const setTab = useCallback(
    (next: string) => {
      const params = new URLSearchParams(window.location.search);
      params.set(param, next);
      navigate(`${location}?${params.toString()}`, { replace: true });
    },
    [location, navigate, param],
  );

  return [tab, setTab];
}
