import { useCallback, useSyncExternalStore } from "react";

/**
 * Button-started work (load results, submit grades, print report cards…) tracked app-wide, so
 * leaving a page and coming back still shows it running: spinner on, button disabled, and the
 * error if it failed. Results themselves belong in shared state (context / react-query) so they
 * land even if the page was closed meanwhile.
 *
 * Keys should include the school id, e.g. `results:by-class:${schoolId}`.
 */
export interface TaskState {
  busy: boolean;
  error: string | null;
}

const IDLE: TaskState = { busy: false, error: null };
const tasks = new Map<string, TaskState>();
const listeners = new Set<() => void>();

function set(key: string, state: TaskState) {
  tasks.set(key, state);
  listeners.forEach((l) => l());
}

export const getTask = (key: string): TaskState => tasks.get(key) ?? IDLE;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/**
 * Run `work` under `key`. `work` may return an error message (shown as the task's error) or
 * nothing. A second run while one is going is ignored. Resolves when the work is done.
 */
export async function runTask(key: string, work: () => Promise<string | null | void>): Promise<void> {
  if (getTask(key).busy) return;
  set(key, { busy: true, error: null });
  try {
    const err = await work();
    set(key, { busy: false, error: typeof err === "string" ? err : null });
  } catch (e) {
    set(key, { busy: false, error: e instanceof Error && e.message ? e.message : "Something went wrong. Please try again." });
  }
}

export function setTaskError(key: string, error: string | null) {
  set(key, { ...getTask(key), error });
}

/** One task's state, kept across pages, and how to run it. */
export function useTask(key: string) {
  const state = useSyncExternalStore(subscribe, () => getTask(key));
  const run = useCallback((work: () => Promise<string | null | void>) => runTask(key, work), [key]);
  const setError = useCallback((error: string | null) => setTaskError(key, error), [key]);
  return { ...state, run, setError };
}

let version = 0;
listeners.add(() => {
  version++;
});
/** Re-render on any task change: for lists that read many tasks with getTask() (e.g. one per row). */
export function useTasksVersion(): number {
  return useSyncExternalStore(subscribe, () => version);
}
