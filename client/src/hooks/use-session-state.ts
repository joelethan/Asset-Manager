import { useEffect, useState } from "react";

/**
 * useState that survives leaving the page and coming back (same browser tab): for the choices
 * people make on a page, like the year, class or tab they were looking at.
 * Pass a key that includes the school id so one school's choices never show up in another.
 */
export function useSessionState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = sessionStorage.getItem(key);
      return saved === null ? initial : (JSON.parse(saved) as T);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // storage full or blocked: the choice just isn't remembered
    }
  }, [key, value]);
  return [value, setValue] as const;
}
