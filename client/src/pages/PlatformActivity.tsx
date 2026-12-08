import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Circle, Search } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { activityApi, type ActivitySessions, type ActivityUser, type SessionStatus } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";

/** "2 h 15 min", "12 min", "under a minute" */
const duration = (seconds: number) => {
  if (seconds < 60) return seconds ? "under a minute" : "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
};
/** "just now", "5 min ago", "3 h ago", "2 days ago", else the date */
const ago = (iso: string | null) => {
  if (!iso) return "never";
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 2) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} day${d === 1 ? "" : "s"} ago`;
  return fmt(iso);
};
const fmt = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const roleLabel = (r: string) => r.replace("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

const STATUS: Record<SessionStatus, { label: string; cls: string }> = {
  ON_NOW: { label: "On now", cls: "bg-emerald-50 text-emerald-700" },
  IDLE: { label: "Signed in, idle", cls: "bg-slate-100 text-slate-600" },
  SIGNED_OUT: { label: "Signed out", cls: "bg-slate-100 text-slate-600" },
  PASSWORD_CHANGED: { label: "Ended: password changed", cls: "bg-amber-50 text-amber-800" },
  REVOKED: { label: "Ended by admin", cls: "bg-red-50 text-red-700" },
  ENDED: { label: "Ended", cls: "bg-slate-100 text-slate-600" },
  TIMED_OUT: { label: "Timed out", cls: "bg-slate-100 text-slate-600" },
};

/** Support view (super admins): who's on Atom now, when people were last on, and for how long. */
export default function PlatformActivity() {
  const [userId, setUserId] = useState<string | null>(null);
  return (
    <AppLayout title="User activity" description="Who's on Atom, when they were last on, and for how long." breadcrumbs={[{ label: "User activity" }]}>
      {userId ? <UserSessions userId={userId} onBack={() => setUserId(null)} /> : <UsersList onPick={setUserId} />}
    </AppLayout>
  );
}

function UsersList({ onPick }: { onPick: (id: string) => void }) {
  const [search, setSearch] = useState("");
  const [school, setSchool] = useState("ALL");
  const { data, isLoading, error } = useQuery({
    queryKey: ["platform-activity-users"],
    queryFn: async (): Promise<ActivityUser[]> => {
      const res = await activityApi.users();
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't load user activity."));
      return res.json();
    },
    refetchInterval: 60_000, // keep "On now" fresh
  });

  const schools = useMemo(() => {
    const m = new Map<string, string>();
    for (const u of data ?? []) for (const s of u.schools) m.set(s.id, s.name);
    return Array.from(m.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [data]);
  const shown = (data ?? []).filter((u) => {
    const q = search.trim().toLowerCase();
    const matches = !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    return matches && (school === "ALL" || u.schools.some((s) => s.id === school));
  });
  const onNow = (data ?? []).filter((u) => u.onNow);

  if (isLoading) {
    return (
      <Card className="border-slate-200">
        <CardContent className="space-y-3 pt-6">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</CardContent>
      </Card>
    );
  }
  if (error) return <p className="rounded-md bg-red-50 p-4 text-sm text-red-700">{(error as Error).message}</p>;

  return (
    <div className="space-y-4">
      <Card className="border-slate-200">
        <CardContent className="pt-6">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
            <Circle className="h-2.5 w-2.5 fill-emerald-500 text-emerald-500" /> On now ({onNow.length})
          </div>
          {onNow.length ? (
            <div className="flex flex-wrap gap-2">
              {onNow.map((u) => (
                <button key={u.id} type="button" onClick={() => onPick(u.id)} className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-sm text-emerald-800 hover:bg-emerald-100">
                  {u.name}
                  {u.schools[0] ? <span className="text-emerald-600"> · {u.schools[0].name}</span> : null}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Nobody has been active in the last 5 minutes.</p>
          )}
        </CardContent>
      </Card>

      <Card className="border-slate-200">
        <CardContent className="pt-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or email" className="pl-9" />
            </div>
            <Select value={school} onValueChange={setSchool}>
              <SelectTrigger className="sm:w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All schools</SelectItem>
                {schools.map(([id, name]) => (
                  <SelectItem key={id} value={id}>{name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Person</th>
                  <th className="py-2 pr-3 font-medium">School · role</th>
                  <th className="py-2 pr-3 font-medium">Last seen</th>
                  <th className="py-2 pr-3 text-right font-medium">Sign-ins (30 days)</th>
                  <th className="py-2 pr-3 text-right font-medium">Time on (30 days)</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {shown.map((u) => (
                  <tr key={u.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2 font-medium text-slate-900">
                        {u.onNow && <Circle className="h-2 w-2 fill-emerald-500 text-emerald-500" aria-label="On now" />}
                        {u.name}
                        {!u.isActive && <span className="rounded bg-slate-100 px-1.5 text-xs font-normal text-slate-500">inactive</span>}
                      </div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">
                      {u.schools.length
                        ? u.schools.map((s) => `${s.name} · ${roleLabel(s.role)}`).join(", ")
                        : u.accountRole === "SUPER_ADMIN"
                          ? "Atom support"
                          : "—"}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600" title={u.lastSeen ? fmt(u.lastSeen) : undefined}>{u.onNow ? "On now" : ago(u.lastSeen)}</td>
                    <td className="py-2.5 pr-3 text-right text-slate-600">{u.sessions30d || "—"}</td>
                    <td className="py-2.5 pr-3 text-right text-slate-600">{duration(u.activeSeconds30d)}</td>
                    <td className="py-2.5 text-right">
                      <Button size="sm" variant="ghost" onClick={() => onPick(u.id)}>Sign-ins</Button>
                    </td>
                  </tr>
                ))}
                {!shown.length && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-slate-500">No one matches.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs text-slate-400">
            Time on counts activity only: a gap of more than 30 minutes is a break. Time is recorded from 8 Dec 2026; sign-in records are kept 90 days.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function UserSessions({ userId, onBack }: { userId: string; onBack: () => void }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["platform-activity-sessions", userId],
    queryFn: async (): Promise<ActivitySessions> => {
      const res = await activityApi.sessions(userId);
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't load sign-ins."));
      return res.json();
    },
  });
  return (
    <Card className="border-slate-200">
      <CardContent className="pt-6">
        <button type="button" onClick={onBack} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" /> All people
        </button>
        {isLoading ? (
          <div className="space-y-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : error ? (
          <p className="rounded-md bg-red-50 p-4 text-sm text-red-700">{(error as Error).message}</p>
        ) : data ? (
          <>
            <h3 className="font-semibold text-slate-900">{data.user.name}</h3>
            <p className="mb-4 text-sm text-slate-500">{data.user.email} · last 50 sign-ins</p>
            {data.sessions.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-medium">Signed in</th>
                      <th className="py-2 pr-3 font-medium">Last active</th>
                      <th className="py-2 pr-3 text-right font-medium">Time on</th>
                      <th className="py-2 pr-3 font-medium">School</th>
                      <th className="py-2 pr-3 font-medium">Device · location</th>
                      <th className="py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.sessions.map((s) => (
                      <tr key={s.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-2.5 pr-3 text-slate-900">{fmt(s.signedInAt)}</td>
                        <td className="py-2.5 pr-3 text-slate-600">{s.lastActiveAt ? ago(s.lastActiveAt) : "—"}</td>
                        <td className="py-2.5 pr-3 text-right text-slate-600">{duration(s.activeSeconds)}</td>
                        <td className="py-2.5 pr-3 text-slate-600">{s.school ?? "—"}</td>
                        <td className="py-2.5 pr-3 text-slate-600">
                          {s.device}
                          {s.location ? <span className="text-slate-400"> · {s.location}</span> : null}
                          {s.ipAddress ? <div className="text-xs text-slate-400">{s.ipAddress}</div> : null}
                        </td>
                        <td className="py-2.5">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[s.status].cls}`}>{STATUS[s.status].label}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-10 text-center text-sm text-slate-500">No sign-ins in the last 90 days.</p>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
