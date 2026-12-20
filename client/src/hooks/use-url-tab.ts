import { useCallback, useEffect } from "react";
import { useLocation, useSearch } from "wouter";

/** Where each page's last tab is kept for this browser tab's session */
const storageKey = (path: string, param: string) => `atom:tab:${path}:${param}`;

function lastTab(path: string, param: string): string | null {
  try {
    return sessionStorage.getItem(storageKey(path, param));
  } catch {
    return null; // storage blocked (private mode, sandboxed frame)
  }
}

function rememberTab(path: string, param: string, tab: string) {
  try {
    sessionStorage.setItem(storageKey(path, param), tab);
  } catch {
    // Not remembering is fine
  }
}

/**
 * Keeps a page's active tab in the URL (`?tab=...`), so a reload or a shared link opens the
 * same tab. Without a tab in the URL (e.g. arriving from the sidebar), the page opens on the
 * tab last used on it in this browser tab's session, else on `fallback`. Unknown tabs fall
 * back the same way. Switching tabs replaces the history entry, so Back leaves the page
 * instead of stepping through its tabs.
 */
export function useUrlTab<T extends string>(
  tabs: readonly T[],
  fallback: T,
  param = "tab",
): [T, (next: string) => void] {
  const search = useSearch();
  const [location, navigate] = useLocation();
  const fromUrl = new URLSearchParams(search).get(param);
  const remembered = lastTab(location, param);
  const tab = tabs.includes(fromUrl as T)
    ? (fromUrl as T)
    : tabs.includes(remembered as T)
      ? (remembered as T)
      : fallback;

  // A tab opened from a link or a reload counts as used too
  useEffect(() => {
    if (tabs.includes(fromUrl as T)) rememberTab(location, param, fromUrl!);
  }, [fromUrl, location, param, tabs]);

  const setTab = useCallback(
    (next: string) => {
      rememberTab(location, param, next);
      const params = new URLSearchParams(window.location.search);
      params.set(param, next);
      navigate(`${location}?${params.toString()}`, { replace: true });
    },
    [location, navigate, param],
  );

  return [tab, setTab];
}
