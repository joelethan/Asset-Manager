import { Fragment, useState } from "react";
import { RefreshButton } from "@/components/common/RefreshButton";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Eye, FileDown, Pencil, Plus, Search, Trash2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { auditApi, schoolsApi, type AuditAction, type AuditChange, type AuditEntry, type AuditScope } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";

const ACTIONS: { value: AuditAction; label: string; icon: typeof Plus; cls: string }[] = [
  { value: "CREATE", label: "Added", icon: Plus, cls: "bg-emerald-50 text-emerald-700" },
  { value: "UPDATE", label: "Changed", icon: Pencil, cls: "bg-blue-50 text-blue-700" },
  { value: "DELETE", label: "Deleted", icon: Trash2, cls: "bg-red-50 text-red-700" },
  { value: "VIEW", label: "Viewed", icon: Eye, cls: "bg-slate-100 text-slate-600" },
  { value: "EXPORT", label: "Downloaded", icon: FileDown, cls: "bg-violet-50 text-violet-700" },
  { value: "ACTION", label: "Other", icon: Zap, cls: "bg-amber-50 text-amber-800" },
];
const actionMeta = (a: AuditAction) => ACTIONS.find((x) => x.value === a) ?? ACTIONS[5];
const fmt = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const words = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();
const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));
const roleLabel = (r: string | null) => (r ? words(r).replace(/^\w/, (c) => c.toUpperCase()) : "");

/**
 * The audit trail list, shared by "My activity" (scope mine), a school's "Audit trail" (scope
 * school) and Atom support (scope all). The server decides what each viewer may see.
 */
export function AuditTrail({ scope, showPeopleFilter, showSchoolFilter }: { scope: AuditScope; showPeopleFilter?: boolean; showSchoolFilter?: boolean }) {
  const [schoolId, setSchoolId] = useState("");
  const [actorId, setActorId] = useState("");
  const [action, setAction] = useState<AuditAction | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const filters = { scope, schoolId: schoolId || undefined, actorId: actorId || undefined, action: action || undefined, from: from || undefined, to: to || undefined, q: q || undefined };

  const { data: schools, isLoading: schoolsLoading } = useQuery({
    queryKey: ["audit-schools"],
    enabled: !!showSchoolFilter,
    queryFn: async (): Promise<{ id: string; name: string }[]> => {
      const res = await schoolsApi.list();
      if (!res.ok) return [];
      const body = await res.json();
      return (Array.isArray(body) ? body : (body?.data ?? [])).map((s: any) => ({ id: s.id, name: s.name }));
    },
  });
  const { data: people, isLoading: peopleLoading } = useQuery({
    queryKey: ["audit-people", scope, schoolId],
    enabled: !!showPeopleFilter,
    queryFn: async (): Promise<{ id: string; name: string }[]> => {
      const res = await auditApi.people(scope, schoolId || undefined);
      return res.ok ? res.json() : [];
    },
  });

  const list = useInfiniteQuery({
    queryKey: ["audit", filters],
    initialPageParam: "",
    queryFn: async ({ pageParam }): Promise<{ entries: AuditEntry[]; nextCursor: string | null }> => {
      const res = await auditApi.list({ ...filters, cursor: pageParam || undefined });
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't load the audit trail."));
      return res.json();
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const entries = list.data?.pages.flatMap((p) => p.entries) ?? [];
  const filtered = !!(schoolId || actorId || action || from || to || q);

  return (
    <Card className="border-slate-200">
      <CardContent className="space-y-4 pt-6">
        {/* Filters */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <form
            className="relative lg:col-span-2"
            onSubmit={(e) => {
              e.preventDefault();
              setQ(search);
            }}
          >
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} onBlur={() => setQ(search)} placeholder="Search, e.g. a student's name" className="pl-9" />
          </form>
          <RefreshButton onRefresh={() => list.refetch()} refreshing={list.isRefetching && !list.isFetchingNextPage} />
          {showSchoolFilter && (
            <Select value={schoolId || "ALL"} onValueChange={(v) => { setSchoolId(v === "ALL" ? "" : v); setActorId(""); }}>
              <SelectTrigger loading={schoolsLoading}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All schools</SelectItem>
                {(schools ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          {showPeopleFilter && (
            <Select value={actorId || "ALL"} onValueChange={(v) => setActorId(v === "ALL" ? "" : v)}>
              <SelectTrigger loading={peopleLoading}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Everyone</SelectItem>
                {(people ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Select value={action || "ALL"} onValueChange={(v) => setAction(v === "ALL" ? "" : (v as AuditAction))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Any kind</SelectItem>
              {ACTIONS.map((a) => <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="flex gap-2 lg:col-span-2">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
          </div>
        </div>
        {filtered && (
          <Button size="sm" variant="ghost" onClick={() => { setSchoolId(""); setActorId(""); setAction(""); setFrom(""); setTo(""); setSearch(""); setQ(""); }}>
            Clear filters
          </Button>
        )}

        {/* Entries */}
        {list.isLoading ? (
          <div className="space-y-2">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : list.error ? (
          <p className="rounded-md bg-red-50 p-4 text-sm text-red-700">{(list.error as Error).message}</p>
        ) : !entries.length ? (
          <div className="rounded-lg border border-dashed border-slate-300 px-6 py-12 text-center">
            <p className="font-semibold text-slate-900">{filtered ? "Nothing matches these filters" : "Nothing recorded yet"}</p>
            <p className="mt-1 text-sm text-slate-500">
              {filtered ? "Try a wider date range or clear the filters." : "Changes, report card downloads and viewing student details appear here."}
            </p>
          </div>
        ) : (
          // Scrolls inside the card (filters and "Show older" stay put); headings stay visible
          <div className="max-h-[max(20rem,calc(100vh-24rem))] overflow-auto rounded-md border border-slate-100">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_theme(colors.slate.200)]">
                <tr className="text-slate-500">
                  <th className="w-8 py-2" />
                  <th className="py-2 pr-3 font-medium">When</th>
                  {scope !== "mine" && <th className="py-2 pr-3 font-medium">Who</th>}
                  <th className="py-2 pr-3 font-medium">What</th>
                  {scope === "all" && <th className="py-2 pr-3 font-medium">School</th>}
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => {
                  const meta = actionMeta(e.action);
                  const Icon = meta.icon;
                  const canOpen = !!e.changes?.length || !!e.ipAddress;
                  const isOpen = open === e.id;
                  return (
                    <Fragment key={e.id}>
                      <tr
                        className={`border-b border-slate-100 ${canOpen ? "cursor-pointer hover:bg-slate-50" : ""}`}
                        onClick={() => canOpen && setOpen(isOpen ? null : e.id)}
                      >
                        <td className="py-2.5 pl-1 text-slate-400">{canOpen ? isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" /> : null}</td>
                        <td className="whitespace-nowrap py-2.5 pr-3 text-slate-600">{fmt(e.at)}</td>
                        {scope !== "mine" && (
                          <td className="py-2.5 pr-3">
                            <div className={`font-medium ${e.isSupport ? "text-indigo-700" : "text-slate-900"}`}>{e.actorName}</div>
                            {e.actorRole && !(e.isSupport && e.actorName === "Atom support") && <div className="text-xs text-slate-500">{roleLabel(e.actorRole)}</div>}
                          </td>
                        )}
                        <td className="py-2.5 pr-3">
                          <span className={`mr-2 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium ${meta.cls}`}>
                            <Icon className="h-3 w-3" /> {meta.label}
                          </span>
                          <span className="text-slate-900">{e.description}</span>
                        </td>
                        {scope === "all" && <td className="py-2.5 pr-3 text-slate-600">{e.school ?? "—"}</td>}
                      </tr>
                      {isOpen && (
                        <tr className="border-b border-slate-100 bg-slate-50/60">
                          <td />
                          <td colSpan={scope === "all" ? 4 : scope === "mine" ? 2 : 3} className="py-3 pr-3">
                            <ChangeDetails changes={e.changes ?? []} />
                            {e.ipAddress && <p className="mt-2 text-xs text-slate-500">IP address: {e.ipAddress}</p>}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {list.hasNextPage && (
          <div className="text-center">
            <Button variant="outline" size="sm" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
              {list.isFetchingNextPage ? "Loading…" : "Show older"}
            </Button>
          </div>
        )}
        <p className="text-xs text-slate-400">Entries can't be edited or deleted, and are kept for 2 years.</p>
      </CardContent>
    </Card>
  );
}

/** Each record the task changed, with before → after for every changed field. */
function ChangeDetails({ changes }: { changes: AuditChange[] }) {
  if (!changes.length) return null;
  return (
    <div className="space-y-3">
      {changes.map((c, i) => {
        const fields = Array.from(new Set([...Object.keys(c.before ?? {}), ...Object.keys(c.after ?? {})])).filter((f) => f !== "id");
        const title = `${c.op === "CREATE" ? "Added" : c.op === "DELETE" ? "Deleted" : "Changed"} ${words(c.model)}${c.label ? `: ${c.label}` : ""}${c.count && c.count > 1 ? ` (${c.count} records)` : ""}`;
        return (
          <div key={i}>
            <p className="mb-1 text-xs font-semibold text-slate-700">{title}</p>
            {fields.length > 0 && (
              <table className="w-full max-w-2xl text-xs">
                <thead>
                  <tr className="text-slate-500">
                    <th className="w-1/4 py-1 pr-3 text-left font-medium">Field</th>
                    {c.op !== "CREATE" && <th className="py-1 pr-3 text-left font-medium">Before</th>}
                    {c.op !== "DELETE" && <th className="py-1 text-left font-medium">After</th>}
                  </tr>
                </thead>
                <tbody>
                  {fields.map((f) => (
                    <tr key={f} className="border-t border-slate-200 align-top">
                      <td className="py-1 pr-3 text-slate-600">{words(f)}</td>
                      {c.op !== "CREATE" && <td className="break-all py-1 pr-3 text-red-700/80">{show(c.before?.[f])}</td>}
                      {c.op !== "DELETE" && <td className="break-all py-1 text-emerald-800">{show(c.after?.[f])}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        );
      })}
    </div>
  );
}
