import { useMemo, useState } from "react";
import { RefreshButton } from "@/components/common/RefreshButton";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Circle, LogOut, Search, ShieldAlert } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { activityApi, type ActivitySessions, type ActivityUser, type FailedReason, type FailedSignIn, type FailedRegistration, type RegistrationFailureReason, type SessionStatus } from "@/lib/api";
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
  const { data, isLoading, error, refetch, isRefetching } = useQuery({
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

      <RecentFailures />
      <FailedRegistrations />

      <Card className="border-slate-200">
        <CardContent className="pt-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or email" className="pl-9" />
            </div>
            <RefreshButton onRefresh={() => refetch()} refreshing={isRefetching} />
            <Select value={school} onValueChange={setSchool}>
              <SelectTrigger loading={isLoading} className="sm:w-64">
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
                  <th className="py-2 pr-3 text-right font-medium">Failed (30 days)</th>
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
                        {u.flags.map((f) => (
                          <span key={f.kind} className="inline-flex items-center gap-1 rounded bg-red-50 px-1.5 text-xs font-medium text-red-700" title="Unusual sign-in activity">
                            <AlertTriangle className="h-3 w-3" />
                            {f.kind === "FAILED_SIGN_INS" ? `${f.count} failed sign-ins today` : `new country: ${f.country}`}
                          </span>
                        ))}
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
                    <td className={`py-2.5 pr-3 text-right ${u.failedSignIns30d ? "font-medium text-red-700" : "text-slate-400"}`}>{u.failedSignIns30d || "—"}</td>
                    <td className="py-2.5 pr-3 text-right text-slate-600">{duration(u.activeSeconds30d)}</td>
                    <td className="py-2.5 text-right">
                      <Button size="sm" variant="ghost" onClick={() => onPick(u.id)}>Sign-ins</Button>
                    </td>
                  </tr>
                ))}
                {!shown.length && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-slate-500">No one matches.</td>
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
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  /** Sign out one session, or (id "ALL") everywhere */
  const signOut = async (id: string) => {
    if (id === "ALL" && !window.confirm("Sign this person out on every device? They'll need to sign in again.")) return;
    setBusy(id);
    const res = id === "ALL" ? await activityApi.revokeAll(userId) : await activityApi.revoke(id);
    setBusy(null);
    if (!res.ok) {
      toast({ title: "Couldn't sign out", description: await errorMessage(res, "Please try again."), variant: "destructive" });
      return;
    }
    const body: { signedOut: number } = await res.json();
    toast({ title: id === "ALL" ? `Signed out everywhere (${body.signedOut})` : "Session signed out", description: "Recorded in the audit trail." });
    await queryClient.invalidateQueries({ queryKey: ["platform-activity-sessions", userId] });
    await queryClient.invalidateQueries({ queryKey: ["platform-activity-users"] });
  };
  const { data, isLoading, error, refetch, isRefetching } = useQuery({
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
        <div className="mb-4 flex items-center justify-between gap-3">
          <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
            <ArrowLeft className="h-4 w-4" /> All people
          </button>
          <RefreshButton onRefresh={() => refetch()} refreshing={isRefetching} />
        </div>
        {isLoading ? (
          <div className="space-y-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : error ? (
          <p className="rounded-md bg-red-50 p-4 text-sm text-red-700">{(error as Error).message}</p>
        ) : data ? (
          <>
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-900">{data.user.name}</h3>
                <p className="text-sm text-slate-500">{data.user.email} · last 50 sign-ins</p>
              </div>
              {data.sessions.some((s) => s.status === "ON_NOW" || s.status === "IDLE") && (
                <Button size="sm" variant="outline" className="text-red-700 hover:text-red-800" disabled={!!busy} onClick={() => signOut("ALL")}>
                  <LogOut className="mr-1.5 h-3.5 w-3.5" /> {busy === "ALL" ? "Signing out…" : "Sign out everywhere"}
                </Button>
              )}
            </div>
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
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2" />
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
                          {s.newCountry && (
                            <span className="ml-1 inline-flex items-center gap-1 rounded bg-red-50 px-1.5 text-xs font-medium text-red-700">
                              <AlertTriangle className="h-3 w-3" /> new country
                            </span>
                          )}
                          {s.ipAddress ? <div className="text-xs text-slate-400">{s.ipAddress}</div> : null}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[s.status].cls}`}>{STATUS[s.status].label}</span>
                        </td>
                        <td className="py-2.5 text-right">
                          {(s.status === "ON_NOW" || s.status === "IDLE") && (
                            <Button size="sm" variant="ghost" className="text-red-700 hover:text-red-800" disabled={!!busy} onClick={() => signOut(s.id)}>
                              {busy === s.id ? "…" : "Sign out"}
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-10 text-center text-sm text-slate-500">No sign-ins in the last 90 days.</p>
            )}
            <h4 className="mb-2 mt-8 text-sm font-semibold text-slate-700">Failed sign-ins (last 50)</h4>
            {data.failures.length ? <FailuresTable rows={data.failures} /> : <p className="text-sm text-slate-500">None in the last 90 days.</p>}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

const REASON: Record<FailedReason, string> = {
  BAD_PASSWORD: "Wrong password",
  UNKNOWN_EMAIL: "No account with this email",
  INACTIVE: "Account inactive",
};

function FailuresTable({ rows, showEmail }: { rows: FailedSignIn[]; showEmail?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="py-2 pr-3 font-medium">When</th>
            {showEmail && <th className="py-2 pr-3 font-medium">Email tried</th>}
            <th className="py-2 pr-3 font-medium">Why it failed</th>
            <th className="py-2 pr-3 font-medium">Device · location</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((f, i) => (
            <tr key={i} className="border-b border-slate-100 last:border-0">
              <td className="whitespace-nowrap py-2 pr-3 text-slate-600">{fmt(f.at)}</td>
              {showEmail && <td className="py-2 pr-3 text-slate-900">{f.email}</td>}
              <td className="py-2 pr-3 text-slate-600">{REASON[f.reason]}</td>
              <td className="py-2 pr-3 text-slate-600">
                {f.device}
                {f.location ? <span className="text-slate-400"> · {f.location}</span> : null}
                {f.ipAddress ? (
                  <div className="text-xs text-slate-400">
                    {f.ipAddress}
                    {f.busyIp && <span className="ml-1 rounded bg-red-50 px-1 font-medium text-red-700">10+ failures from this IP today</span>}
                  </div>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Latest failed sign-ins across Atom, including emails that have no account. */
function RecentFailures() {
  const [open, setOpen] = useState(false);
  const { data } = useQuery({
    queryKey: ["platform-activity-failures"],
    queryFn: async (): Promise<FailedSignIn[]> => {
      const res = await activityApi.failures();
      return res.ok ? res.json() : [];
    },
    refetchInterval: 60_000,
  });
  const rows = data ?? [];
  const today = rows.filter((r) => Date.now() - new Date(r.at).getTime() < 24 * 3600 * 1000).length;
  const busy = rows.some((r) => r.busyIp);
  return (
    <Card className={busy ? "border-red-200" : "border-slate-200"}>
      <CardContent className="pt-6">
        <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-3 text-left">
          <span className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <ShieldAlert className={`h-4 w-4 ${busy ? "text-red-600" : "text-slate-400"}`} />
            Failed sign-ins: {today} in the last 24 hours
            {busy && <span className="rounded bg-red-50 px-1.5 text-xs font-medium text-red-700">many from one IP</span>}
          </span>
          <span className="text-sm text-primary">{open ? "Hide" : "Show"}</span>
        </button>
        {open && <div className="mt-4">{rows.length ? <FailuresTable rows={rows.slice(0, 30)} showEmail /> : <p className="text-sm text-slate-500">None recorded.</p>}</div>}
      </CardContent>
    </Card>
  );
}

const REGISTRATION_REASON: Record<RegistrationFailureReason, string> = {
  REGISTER_EMAIL_TAKEN: "Email already registered",
  REGISTER_INVALID: "Details rejected (validation or terms)",
  REGISTER_ERROR: "Server error",
};

/** Latest failed registrations across Atom. A request that never reached the server isn't recorded. */
function FailedRegistrations() {
  const [open, setOpen] = useState(false);
  const { data } = useQuery({
    queryKey: ["platform-activity-failed-registrations"],
    queryFn: async (): Promise<FailedRegistration[]> => {
      const res = await activityApi.failedRegistrations();
      return res.ok ? res.json() : [];
    },
    refetchInterval: 60_000,
  });
  const rows = data ?? [];
  const today = rows.filter((r) => Date.now() - new Date(r.at).getTime() < 24 * 3600 * 1000).length;
  const serverErrors = rows.some((r) => r.reason === "REGISTER_ERROR" && Date.now() - new Date(r.at).getTime() < 24 * 3600 * 1000);
  return (
    <Card className={serverErrors ? "border-red-200" : "border-slate-200"}>
      <CardContent className="pt-6">
        <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-3 text-left">
          <span className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <ShieldAlert className={`h-4 w-4 ${serverErrors ? "text-red-600" : "text-slate-400"}`} />
            Failed registrations: {today} in the last 24 hours
            {serverErrors && <span className="rounded bg-red-50 px-1.5 text-xs font-medium text-red-700">server errors today</span>}
          </span>
          <span className="text-sm text-primary">{open ? "Hide" : "Show"}</span>
        </button>
        {open && (
          <div className="mt-4">
            {rows.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-medium">When</th>
                      <th className="py-2 pr-3 font-medium">Email tried</th>
                      <th className="py-2 pr-3 font-medium">Why it failed</th>
                      <th className="py-2 pr-3 font-medium">Device � location</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 30).map((f, i) => (
                      <tr key={i} className="border-b border-slate-100 last:border-0">
                        <td className="whitespace-nowrap py-2 pr-3 text-slate-600">{fmt(f.at)}</td>
                        <td className="py-2 pr-3 text-slate-900">{f.email || <span className="text-slate-400">(none)</span>}</td>
                        <td className="py-2 pr-3 text-slate-600">{REGISTRATION_REASON[f.reason] ?? f.reason}</td>
                        <td className="py-2 pr-3 text-slate-600">
                          {f.device}
                          {f.location ? <span className="text-slate-400"> � {f.location}</span> : null}
                          {f.ipAddress ? <div className="text-xs text-slate-400">{f.ipAddress}</div> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-slate-500">None recorded.</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
