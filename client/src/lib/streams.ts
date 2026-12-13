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

export interface PickGroup<T> {
  /** The parent class id for streams, else the class's own id */
  key: string;
  /** "S2" for a class's streams, else the class name */
  label: string;
  /** Streams of one class, or just the class itself */
  items: T[];
  isStreams: boolean;
}

/**
 * Classes students can be in, grouped for a picker: streams under their class ("S2": S2 East,
 * S2 West), every other class on its own. Keeps the order the classes came in.
 * The parent isn't in the list (only its streams are), so its name is the stream's full name
 * without the stream part ("S2 East" - "East" = "S2").
 */
export function groupForPicking<T extends StreamAware & { name: string; stream_name?: string | null }>(classes: T[]): PickGroup<T>[] {
  const groups: PickGroup<T>[] = [];
  const byParent = new Map<string, PickGroup<T>>();
  for (const c of classes) {
    if (!c.parent_id) {
      groups.push({ key: c.id, label: c.name, items: [c], isStreams: false });
      continue;
    }
    let g = byParent.get(c.parent_id);
    if (!g) {
      const suffix = c.stream_name ? ` ${c.stream_name}` : "";
      const label = suffix && c.name.endsWith(suffix) ? c.name.slice(0, -suffix.length) : c.name;
      g = { key: c.parent_id, label, items: [], isStreams: true };
      byParent.set(c.parent_id, g);
      groups.push(g);
    }
    g.items.push(c);
  }
  return groups;
}
