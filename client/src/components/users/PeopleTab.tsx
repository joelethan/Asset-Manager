import { useCurrentRole } from "@/context/TenantContext";
import { RefreshButton } from "@/components/common/RefreshButton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApi, lifecycleApi, usersApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { AddUserDialog } from "./AddUserDialog";
import { EditRoleDialog } from "./EditRoleDialog";
import { ReasonDialog } from "./ReasonDialog";
import { roleLabel, SCHOOL_ADMIN_OPTION, STAFF_ROLE_OPTIONS } from "@/lib/roles";
import {
  accountStatus,
  adminChangeBlocked,
  filterPeople,
  lastSeenLabel,
  PEOPLE_ROLES,
  peopleCounts,
  STATUS_LABEL,
  type AccountStatus,
  type Person,
  type RoleFilter,
  type SortKey,
  type StatusFilter,
} from "@/lib/people";
import { ArrowDown, ArrowUp, ArrowUpDown, Loader2, Mail, UserPlus, X } from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { fetchJson, REFRESH_ON_OPEN } from "@/lib/fetch-json";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

type Status = { type: "success" | "error"; text: string };

const STATUS_STYLE: Record<AccountStatus, string> = {
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  invite_pending: "bg-amber-50 text-amber-800 border-amber-200",
  deactivated: "bg-slate-100 text-slate-600 border-slate-200",
};

const ROLE_CHIPS: { value: RoleFilter; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "SCHOOL_ADMIN", label: "Admins" },
  { value: "TEACHER", label: "Teachers" },
  { value: "BURSAR", label: "Bursars" },
];

const fullName = (p: Person) => `${p.first_name} ${p.last_name}`.trim();

/**
 * Everyone who works at the school (admins, teachers, bursars) in one list: who is active, who hasn't
 * accepted their invite yet, and when people last signed in.
 */
export function PeopleTab({ onStatus }: { onStatus: (s: Status) => void }) {
  const { profile } = useProfile();
  const currentRole = useCurrentRole();
  const isSupport = currentRole === "SUPER_ADMIN";
  const isSchoolAdmin = currentRole === "SCHOOL_ADMIN";
  const queryClient = useQueryClient();

  // Cached list shows instantly on return; refreshed in the background on every open.
  const peopleQuery = useQuery({
    queryKey: ["system-users", "people", profile?.id],
    queryFn: async () =>
      (await fetchJson<Person[]>(usersApi.list())).filter((u) => (PEOPLE_ROLES as readonly string[]).includes(u.role)),
    enabled: !!profile,
    ...REFRESH_ON_OPEN,
  });
  const people = peopleQuery.data ?? [];
  const load = () => queryClient.invalidateQueries({ queryKey: ["system-users", "people"] });

  // Filters and sorting
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<RoleFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "name", desc: false });
  const rows = useMemo(() => filterPeople(people, { search, role, status, sort: sort.key, desc: sort.desc }), [people, search, role, status, sort]);
  const counts = useMemo(() => peopleCounts(people), [people]);
  const filtered = !!search.trim() || role !== "all" || status !== "all";
  const sortBy = (key: SortKey) =>
    // Dates read newest first on the first click; names and roles A to Z
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key === "last_login" || key === "created_at" }));

  // Invite or reset link: the server sends "set your password" to anyone who hasn't chosen one yet
  const [sendingId, setSendingId] = useState<string | null>(null);
  const sendLink = async (p: Person) => {
    const invite = accountStatus(p) === "invite_pending";
    setSendingId(p.id);
    try {
      const res = await adminApi.triggerUserPasswordReset(p.id);
      onStatus(
        res.ok
          ? { type: "success", text: invite ? `Invite sent again to ${p.email}.` : `Reset link sent to ${p.email}.` }
          : { type: "error", text: await errorMessage(res, `Couldn't send the ${invite ? "invite" : "reset link"}. Try again.`) },
      );
    } catch {
      onStatus({ type: "error", text: `Couldn't send the ${invite ? "invite" : "reset link"}. Check your connection.` });
    } finally {
      setSendingId(null);
    }
  };

  // Remove from school (membership only) and change role: school admins, not for themselves or the last admin
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [pendingRemove, setPendingRemove] = useState<Person | null>(null);
  const [removing, setRemoving] = useState(false);
  const blocked = (p: Person) => adminChangeBlocked(p, people, profile?.id);

  const confirmRemove = async () => {
    if (!pendingRemove) return;
    const p = pendingRemove;
    setRemoving(true);
    try {
      const res = await usersApi.removeFromSchool(p.id);
      if (!res.ok) throw new Error(await errorMessage(res, "Unable to remove this person."));
      onStatus({ type: "success", text: `${fullName(p)} was removed from this school.` });
      load();
    } catch (err) {
      onStatus({ type: "error", text: err instanceof Error ? err.message : "Unable to remove this person." });
    } finally {
      setRemoving(false);
      setPendingRemove(null);
    }
  };

  // Support only: delete the whole account (restorable for 6 months)
  const [pendingDelete, setPendingDelete] = useState<Person | null>(null);
  const confirmDelete = async ({ reason }: { reason: string }) => {
    if (!pendingDelete) return;
    const res = await lifecycleApi.deleteUser(pendingDelete.id, reason);
    // Shown inside the dialog, which stays open
    if (!res.ok) throw new Error(await errorMessage(res, "Unable to delete this account."));
    const payload = await res.json().catch(() => ({}));
    onStatus({ type: "success", text: payload?.message || payload?.data?.message || "Account deleted." });
    if (res.ok) {
      setPendingDelete(null);
      load();
    }
  };

  const SortHeader = ({ k, children, className = "" }: { k: SortKey; children: React.ReactNode; className?: string }) => (
    <th className={`px-3 py-2 text-sm font-medium ${className}`} aria-sort={sort.key === k ? (sort.desc ? "descending" : "ascending") : "none"}>
      <button type="button" className="inline-flex items-center gap-1 hover:text-slate-900" onClick={() => sortBy(k)}>
        {children}
        {sort.key !== k ? (
          <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
        ) : sort.desc ? (
          <ArrowDown className="h-3.5 w-3.5" />
        ) : (
          <ArrowUp className="h-3.5 w-3.5" />
        )}
      </button>
    </th>
  );

  return (
    <Card className="border-slate-200">
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {ROLE_CHIPS.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setRole(c.value)}
              aria-pressed={role === c.value}
              className={`rounded-full border px-3 py-1 text-sm transition ${
                role === c.value ? "border-primary bg-primary text-primary-foreground" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {c.label} <span className={role === c.value ? "opacity-80" : "text-slate-400"}>{counts.role[c.value] ?? 0}</span>
            </button>
          ))}
          <div className="ml-auto">
            <Button onClick={() => setAdding(true)} className="inline-flex items-center gap-2">
              <UserPlus className="h-4 w-4" />
              Add person
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Input
            placeholder="Search name, email or role"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-w-[14rem] flex-1 sm:max-w-xs"
            aria-label="Search people"
          />
          <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
            <SelectTrigger className="w-48" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {(Object.keys(STATUS_LABEL) as AccountStatus[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABEL[s]} ({counts.status[s] ?? 0})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <RefreshButton onRefresh={() => peopleQuery.refetch()} refreshing={peopleQuery.isRefetching} />
          {filtered && (
            <Button
              variant="ghost"
              size="sm"
              className="gap-1 text-slate-600"
              onClick={() => {
                setSearch("");
                setRole("all");
                setStatus("all");
              }}
            >
              <X className="h-4 w-4" /> Clear
            </Button>
          )}
          {!!counts.status.invite_pending && status !== "invite_pending" && (
            <button type="button" className="text-sm text-amber-800 hover:underline" onClick={() => setStatus("invite_pending")}>
              {counts.status.invite_pending} haven't accepted their invite
            </button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-left table-auto border-collapse">
            <thead>
              <tr className="bg-gray-100">
                <SortHeader k="name">Name</SortHeader>
                <SortHeader k="role">Role</SortHeader>
                <th className="px-3 py-2 text-sm font-medium">Status</th>
                <SortHeader k="last_login">Last signed in</SortHeader>
                <SortHeader k="created_at">Added</SortHeader>
                <th className="px-3 py-2 text-sm font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody aria-busy={peopleQuery.isFetching}>
              {peopleQuery.isLoading ? (
                [...Array(6)].map((_, i) => (
                  <tr key={i} className="border-t">
                    <td className="px-3 py-3"><Skeleton className="h-8 w-44" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-4 w-20" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-4 w-24" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-4 w-20" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-4 w-20" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-4 w-28 ml-auto" /></td>
                  </tr>
                ))
              ) : peopleQuery.isError ? (
                <tr>
                  <td colSpan={6} className="py-4 text-sm text-red-600">Couldn't load the school's people. Refresh to try again.</td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                    {filtered ? "Nobody matches these filters." : "No one yet. Add your admins, teachers and bursars so they can sign in."}
                  </td>
                </tr>
              ) : (
                rows.map((p) => {
                  const st = accountStatus(p);
                  const isMe = p.id === profile?.id;
                  const why = blocked(p);
                  return (
                    <tr key={p.id} className="border-t align-top">
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-900">
                          {fullName(p)}
                          {isMe && <span className="ml-1.5 text-xs font-normal text-slate-500">(you)</span>}
                        </div>
                        <div className="text-sm text-slate-500">{p.email}</div>
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant={p.role === "SCHOOL_ADMIN" ? "default" : "secondary"}>{roleLabel(p.role)}</Badge>
                      </td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex rounded border px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[st]}`}>{STATUS_LABEL[st]}</span>
                        {st === "active" && p.email_verified === false && <div className="mt-0.5 text-xs text-slate-500">Email not verified</div>}
                      </td>
                      <td className="px-3 py-2 text-sm text-slate-700" title={p.last_login ? new Date(p.last_login).toLocaleString() : undefined}>
                        {lastSeenLabel(p.last_login)}
                      </td>
                      <td className="px-3 py-2 text-sm text-slate-700">{new Date(p.created_at).toLocaleDateString()}</td>
                      <td className="px-3 py-2 text-right space-x-2 whitespace-nowrap">
                        {st !== "deactivated" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => sendLink(p)}
                            disabled={sendingId === p.id}
                            className="inline-flex items-center gap-1.5"
                            title={st === "invite_pending" ? "Email them a new link to set their password" : "Email them a link to choose a new password"}
                          >
                            {sendingId === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                            {sendingId === p.id ? "Sending…" : st === "invite_pending" ? "Resend invite" : "Send reset link"}
                          </Button>
                        )}
                        {isSchoolAdmin && !isMe && (
                          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(p)} disabled={!!why} title={why ?? "Change their role at this school"}>
                            Edit role
                          </Button>
                        )}
                        {isSchoolAdmin && !isMe && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="text-red-600 hover:text-red-700"
                            onClick={() => setPendingRemove(p)}
                            disabled={!!why}
                            title={why ?? "Remove from this school"}
                          >
                            Remove
                          </Button>
                        )}
                        {isSupport && !isMe && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="text-red-700 border-red-200 hover:bg-red-50"
                            onClick={() => setPendingDelete(p)}
                            title="Delete the whole account (support only)"
                          >
                            Delete account
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {rows.length > 0 && (
          <p className="mt-3 text-sm text-slate-500">
            Showing {rows.length} of {people.length}
          </p>
        )}
      </CardContent>

      <AddUserDialog
        open={adding}
        onOpenChange={setAdding}
        title="Add person"
        submitLabel="Add person"
        roles={isSchoolAdmin ? [...STAFF_ROLE_OPTIONS, SCHOOL_ADMIN_OPTION] : STAFF_ROLE_OPTIONS}
        onStatus={onStatus}
        onAdded={load}
      />

      <EditRoleDialog
        person={editing ? { id: editing.id, name: fullName(editing), role: editing.role } : null}
        onClose={() => setEditing(null)}
        onStatus={onStatus}
        onChanged={load}
      />

      <ReasonDialog
        open={!!pendingDelete}
        title={pendingDelete ? `Delete ${fullName(pendingDelete)}'s account?` : ""}
        description="They're locked out of every school straight away and their sessions end. The account can be restored from Deleted Accounts for 6 months."
        confirmLabel="Delete account"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />

      {/* Stays open until the removal finishes (or fails), so it's clear something is happening */}
      <AlertDialog open={!!pendingRemove} onOpenChange={(o) => { if (!o && !removing) setPendingRemove(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove from this school?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingRemove
                ? `${fullName(pendingRemove)} will lose access to this school straight away. Their Atom account and any other schools they work at are not affected. You can add them back later with "Add person".`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault(); // don't close straight away; confirmRemove closes it when done
                void confirmRemove();
              }}
              disabled={removing}
              className="bg-red-600 hover:bg-red-700"
            >
              {removing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Removing…
                </>
              ) : (
                "Remove"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
