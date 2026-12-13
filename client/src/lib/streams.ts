/** Class streams: a stream is a class linked under its parent (S1 -> S1 East). Mirrors the API's streams.logic.ts. */
export interface StreamAware {
  id: string;
  parent_id?: string | null;
  is_archived?: boolean;
}

/** Active streams of a class. */
export const streamsOf = <T extends StreamAware>(classes: T[], classId: string): T[] =>
  classes.filter((c) => c.parent_id === classId && !c.is_archived);

/**
 * The classes students can be in: every class, except a class that's split into streams,
 * whose streams take its place (S1 -> S1 East, S1 West).
 */
export function enrollableClasses<T extends StreamAware>(classes: T[]): T[] {
  const withStreams = new Set(classes.filter((c) => c.parent_id && !c.is_archived).map((c) => c.parent_id));
  return classes.filter((c) => !withStreams.has(c.id));
}

/** Top-level classes, each followed by its streams (for lists). */
export function classesWithStreams<T extends StreamAware>(classes: T[]): { cls: T; streams: T[] }[] {
  return classes.filter((c) => !c.parent_id).map((cls) => ({ cls, streams: streamsOf(classes, cls.id) }));
}
