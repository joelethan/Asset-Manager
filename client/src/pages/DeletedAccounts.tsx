import { useUrlTab } from "@/hooks/use-url-tab";
import { RefreshButton } from "@/components/common/RefreshButton";
import { AppLayout } from "@/components/layout/AppLayout";
import { ReasonDialog } from "@/components/users/ReasonDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { lifecycleApi, schoolsApi } from "@/lib/api";
import { fetchJson, REFRESH_ON_OPEN } from "@/lib/fetch-json";
import { roleLabel } from "@/lib/roles";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useMemo, useState } from "react";

interface DeletedUser {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  deleted_at: string;
  deletion_reason: string | null;
  schools: { id: string; name: string }[];
  restore_until: string;
  days_left: number;
}
interface DeletedSchool {
  id: string;
  name: string;
  code: string;
  email: string;
  deleted_at: string;
  deletion_reason: string | null;
  restore_until: string;
  days_left: number;
}
interface School {
  id: string;
  name: string;
  code: string;
  email: string;
}

type Pending =
  | { kind: "delete-school"; id: string; name: string }
  | { kind: "restore-user"; id: string; name: string }
  | { kind: "restore-school"; id: string; name: string };

const fmt = (d: string) => new Date(d).toLocaleDateString();

/** Support (SUPER_ADMIN): delete schools, and restore deleted users and schools within 6 months. */
export default function DeletedAccounts() {
  const [tab, setTab] = useUrlTab(["schools", "users", "deleted-schools"], "schools");
  const [search, setSearch] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [status, setStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const qc = useQueryClient();

  const schools = useQuery({
    queryKey: ["lifecycle", "schools"],
    queryFn: () => fetchJson<School[]>(schoolsApi.list()),
    enabled: tab === "schools",
    ...REFRESH_ON_OPEN,
  });
  const deletedUsers = useQuery({
    queryKey: ["lifecycle", "deleted-users"],
    queryFn: () => fetchJson<DeletedUser[]>(lifecycleApi.deletedUsers()),
    enabled: tab === "users",
    ...REFRESH_ON_OPEN,
  });
  const deletedSchools = useQuery({
    queryKey: ["lifecycle", "deleted-schools"],
    queryFn: () => fetchJson<DeletedSchool[]>(lifecycleApi.deletedSchools()),
    enabled: tab === "deleted-schools",
    ...REFRESH_ON_OPEN,
  });

  const q = search.trim().toLowerCase();
  const match = (...v: (string | null | undefined)[]) => !q || v.some((x) => x?.toLowerCase().includes(q));
  const schoolRows = useMemo(() => (schools.data ?? []).filter((s) => match(s.name, s.code, s.email)), [schools.data, q]);
  const userRows = useMemo(
    () => (deletedUsers.data ?? []).filter((u) => match(u.first_name, u.last_name, u.email, ...u.schools.map((s) => s.name))),
    [deletedUsers.data, q],
  );
  const deletedSchoolRows = useMemo(
    () => (deletedSchools.data ?? []).filter((s) => match(s.name, s.code, s.email)),
    [deletedSchools.data, q],
  );

  const run = async (data: { reason: string; ticketNumber?: number }) => {
    if (!pending) return;
    const res =
      pending.kind === "delete-school"
        ? await lifecycleApi.deleteSchool(pending.id, data.reason)
        : pending.kind === "restore-user"
          ? await lifecycleApi.restoreUser(pending.id, data)
          : await lifecycleApi.restoreSchool(pending.id, data);
    const payload = await res.json().catch(() => ({}));
    if (res.ok) {
      setStatus({ type: "success", text: payload?.message || "Done." });
      setPending(null);
      qc.invalidateQueries({ queryKey: ["lifecycle"] });
    } else {
      const msg = Array.isArray(payload?.message) ? payload.message.join(", ") : payload?.message;
      setStatus({ type: "error", text: msg || "Something went wrong." });
    }
  };

  const dialog = pending && {
    "delete-school": {
      title: `Delete ${pending.name}?`,
      description:
        "Everyone at this school loses access straight away. The school can be restored from Deleted schools for 6 months; after that it is permanently closed (its records are kept, but it can never be restored).",
      confirmLabel: "Delete school",
      destructive: true,
    },
    "restore-user": {
      title: `Restore ${pending.name}?`,
      description:
        "Their account is reactivated and they're emailed a link to set a new password. Schools they were removed from separately are not added back.",
      confirmLabel: "Restore user",
    },
    "restore-school": {
      title: `Restore ${pending.name}?`,
      description: "The school is reactivated and its admins are emailed that access is back.",
      confirmLabel: "Restore school",
    },
  }[pending.kind];

  const Empty = ({ text }: { text: string }) => (
    <tr>
      <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">{text}</td>
    </tr>
  );
  const DaysLeft = ({ days, until }: { days: number; until: string }) => (
    <Badge variant={days <= 14 ? "destructive" : "secondary"} title={`Can be restored until ${fmt(until)}`}>
      {days} day{days === 1 ? "" : "s"} left
    </Badge>
  );

  return (
    <AppLayout
      title="Deleted accounts"
      description="Delete schools, and restore deleted users and schools within 6 months."
      breadcrumbs={[{ label: "Deleted accounts" }]}
    >
      {status && (
        <div
          className={`mb-4 flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${
            status.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"
          }`}
          role="status"
          aria-live="polite"
        >
          {status.type === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
          <span>{status.text}</span>
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList className="flex w-full justify-start overflow-x-auto overflow-y-hidden md:grid md:grid-cols-3 border-b">
          <TabsTrigger value="schools">Schools</TabsTrigger>
          <TabsTrigger value="users">Deleted users</TabsTrigger>
          <TabsTrigger value="deleted-schools">Deleted schools</TabsTrigger>
        </TabsList>

        <Card className="mt-4 border-slate-200">
          <CardHeader className="gap-3">
            <CardTitle className="text-base">
              {tab === "schools" ? "Active schools" : tab === "users" ? "Deleted users" : "Deleted schools"}
            </CardTitle>
            <CardDescription>
              {tab === "schools"
                ? "To delete a single user's account, use System Users → People."
                : "Restore only after verifying the request (see the support ticket). After 6 months, accounts and schools are permanently closed and can no longer be restored."}
            </CardDescription>
            <div className="flex flex-wrap items-center gap-2">
              <Input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
              <RefreshButton
                onRefresh={() => (tab === "schools" ? schools : tab === "users" ? deletedUsers : deletedSchools).refetch()}
                refreshing={(tab === "schools" ? schools : tab === "users" ? deletedUsers : deletedSchools).isRefetching}
              />
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <TabsContent value="schools" className="mt-0">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="px-3 py-2 font-medium">School</th>
                    <th className="px-3 py-2 font-medium">Code</th>
                    <th className="px-3 py-2 font-medium">Email</th>
                    <th className="px-3 py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {schools.isLoading ? <Empty text="Loading..." /> : schools.isError ? <Empty text="Failed to load schools." /> :
                    schoolRows.length === 0 ? <Empty text="No schools." /> :
                    schoolRows.map((s) => (
                      <tr key={s.id} className="border-t">
                        <td className="px-3 py-2">{s.name}</td>
                        <td className="px-3 py-2">{s.code}</td>
                        <td className="px-3 py-2">{s.email}</td>
                        <td className="px-3 py-2 text-right">
                          <Button size="sm" variant="outline" className="text-red-600 hover:text-red-700"
                            onClick={() => setPending({ kind: "delete-school", id: s.id, name: s.name })}>
                            Delete
                          </Button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </TabsContent>

            <TabsContent value="users" className="mt-0">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="px-3 py-2 font-medium">Name</th>
                    <th className="px-3 py-2 font-medium">Role / schools</th>
                    <th className="px-3 py-2 font-medium">Deleted</th>
                    <th className="px-3 py-2 font-medium">Reason</th>
                    <th className="px-3 py-2 font-medium">Restore window</th>
                    <th className="px-3 py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {deletedUsers.isLoading ? <Empty text="Loading..." /> : deletedUsers.isError ? <Empty text="Failed to load deleted users." /> :
                    userRows.length === 0 ? <Empty text="No deleted users in the last 6 months." /> :
                    userRows.map((u) => (
                      <tr key={u.id} className="border-t align-top">
                        <td className="px-3 py-2">
                          <div className="font-medium">{u.first_name} {u.last_name}</div>
                          <div className="text-xs text-slate-500">{u.email}</div>
                        </td>
                        <td className="px-3 py-2">
                          {roleLabel(u.role)}
                          <div className="text-xs text-slate-500">{u.schools.map((s) => s.name).join(", ") || "No school"}</div>
                        </td>
                        <td className="px-3 py-2">{fmt(u.deleted_at)}</td>
                        <td className="px-3 py-2 max-w-xs">{u.deletion_reason ?? "—"}</td>
                        <td className="px-3 py-2"><DaysLeft days={u.days_left} until={u.restore_until} /></td>
                        <td className="px-3 py-2 text-right">
                          <Button size="sm" onClick={() => setPending({ kind: "restore-user", id: u.id, name: `${u.first_name} ${u.last_name}` })}>
                            Restore
                          </Button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </TabsContent>

            <TabsContent value="deleted-schools" className="mt-0">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="px-3 py-2 font-medium">School</th>
                    <th className="px-3 py-2 font-medium">Deleted</th>
                    <th className="px-3 py-2 font-medium">Reason</th>
                    <th className="px-3 py-2 font-medium">Restore window</th>
                    <th className="px-3 py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {deletedSchools.isLoading ? <Empty text="Loading..." /> : deletedSchools.isError ? <Empty text="Failed to load deleted schools." /> :
                    deletedSchoolRows.length === 0 ? <Empty text="No deleted schools in the last 6 months." /> :
                    deletedSchoolRows.map((s) => (
                      <tr key={s.id} className="border-t align-top">
                        <td className="px-3 py-2">
                          <div className="font-medium">{s.name}</div>
                          <div className="text-xs text-slate-500">{s.code} · {s.email}</div>
                        </td>
                        <td className="px-3 py-2">{fmt(s.deleted_at)}</td>
                        <td className="px-3 py-2 max-w-xs">{s.deletion_reason ?? "—"}</td>
                        <td className="px-3 py-2"><DaysLeft days={s.days_left} until={s.restore_until} /></td>
                        <td className="px-3 py-2 text-right">
                          <Button size="sm" onClick={() => setPending({ kind: "restore-school", id: s.id, name: s.name })}>
                            Restore
                          </Button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </TabsContent>
          </CardContent>
        </Card>
      </Tabs>

      {dialog && pending && (
        <ReasonDialog
          open
          title={dialog.title}
          description={dialog.description}
          confirmLabel={dialog.confirmLabel}
          destructive={"destructive" in dialog ? dialog.destructive : false}
          withTicket
          onCancel={() => setPending(null)}
          onConfirm={run}
        />
      )}
    </AppLayout>
  );
}
