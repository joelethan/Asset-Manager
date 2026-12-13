import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { groupForPicking } from "@/lib/streams";

interface ClassOption {
  id: string;
  name: string;
  parent_id?: string | null;
  stream_name?: string | null;
}

/**
 * Pick the class for an assessment: one class, or one or more streams of the SAME class (streams
 * of one class usually sit the same test). Picking from another class starts a new selection.
 */
export function ClassMultiSelect({
  id,
  classes,
  value,
  onChange,
}: {
  id?: string;
  classes: ClassOption[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const groups = useMemo(() => groupForPicking(classes), [classes]);
  const chosen = new Set(value);
  const names = classes.filter((c) => chosen.has(c.id)).map((c) => c.name);

  const groupOf = (classId: string) => groups.find((g) => g.items.some((i) => i.id === classId));
  const currentGroup = value.length ? groupOf(value[0]) : undefined;
  const toggle = (ids: string[], on: boolean) => {
    const target = groupOf(ids[0]);
    // Another class, or a class without streams: replace rather than add
    const fresh = on && (!currentGroup || target?.key !== currentGroup.key || !target?.isStreams);
    const next = new Set(fresh ? [] : value);
    ids.forEach((i) => (on ? next.add(i) : next.delete(i)));
    // Keep the classes' own order
    onChange(classes.filter((c) => next.has(c.id)).map((c) => c.id));
  };

  // A whole class's streams chosen reads "S2 (all streams)"
  const summary = groups
    .map((g) => {
      const picked = g.items.filter((i) => chosen.has(i.id));
      if (!picked.length) return null;
      if (g.isStreams && picked.length === g.items.length && g.items.length > 1) return `${g.label} (all streams)`;
      return picked.map((p) => p.name).join(", ");
    })
    .filter(Boolean)
    .join(", ");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" className="w-full justify-between font-normal" aria-expanded={open}>
          <span className={`truncate ${names.length ? "text-slate-900" : "text-muted-foreground"}`}>
            {names.length ? summary : "Select classes..."}
          </span>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[16rem] p-0" align="start">
        <p className="border-b px-3 py-2 text-xs text-slate-500">One class, or several streams of the same class.</p>
        {!groups.length ? (
          <p className="px-4 py-3 text-sm text-gray-500">No classrooms available</p>
        ) : (
          <div className="max-h-72 overflow-y-auto p-1">
            {groups.map((g) => {
              const ids = g.items.map((i) => i.id);
              const pickedCount = ids.filter((i) => chosen.has(i)).length;
              if (!g.isStreams) {
                const c = g.items[0];
                return (
                  <label key={g.key} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-slate-50">
                    <Checkbox checked={chosen.has(c.id)} onCheckedChange={(v) => toggle([c.id], !!v)} />
                    {c.name}
                  </label>
                );
              }
              return (
                <div key={g.key} className="py-0.5">
                  <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm font-medium hover:bg-slate-50">
                    <Checkbox
                      checked={pickedCount === ids.length ? true : pickedCount ? "indeterminate" : false}
                      onCheckedChange={() => toggle(ids, pickedCount !== ids.length)}
                    />
                    {g.label} <span className="font-normal text-slate-500">· all streams</span>
                  </label>
                  {g.items.map((s) => (
                    <label key={s.id} className="ml-6 flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-slate-50">
                      <Checkbox checked={chosen.has(s.id)} onCheckedChange={(v) => toggle([s.id], !!v)} />
                      {s.name}
                    </label>
                  ))}
                </div>
              );
            })}
          </div>
        )}
        {value.length > 1 && (
          <p className="border-t px-3 py-2 text-xs text-slate-500">
            Creates {value.length} assessments, one per stream, each with its own marks.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
