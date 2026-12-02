import { useCurrentRole } from "@/context/TenantContext";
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
import { adminApi, lifecycleApi, usersApi } from "@/lib/api";
import { AddUserDialog } from "./AddUserDialog";
import { EditRoleDialog } from "./EditRoleDialog";
import { ReasonDialog } from "./ReasonDialog";
import { roleLabel, STAFF_ROLE_OPTIONS } from "@/lib/roles";
import { Loader2, UserPlus } from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { fetchJson, REFRESH_ON_OPEN } from "@/lib/fetch-json";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

interface StaffUser {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

const STAFF_ROLES = STAFF_ROLE_OPTIONS.map((r) => r.value as string);

export function StaffTab({ onStatus }: { onStatus: (s: { type: "success" | "error"; text: string }) => void }) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const { profile } = useProfile();
  const queryClient = useQueryClient();

  // Cached staff list shows instantly on return; refreshed in the background on every open.
  const staffQuery = useQuery({
    queryKey: ["system-users", "staff", profile?.id],
    queryFn: async () =>
      (await fetchJson<StaffUser[]>(usersApi.list())).filter((u) => STAFF_ROLES.includes(u.role)),
    enabled: !!profile,
    ...REFRESH_ON_OPEN,
  });
  const staff = staffQuery.data ?? [];
  const loading = staffQuery.isLoading;
  const error = staffQuery.isError ? "Failed to load staff." : null;
  const load = () => queryClient.invalidateQueries({ queryKey: ["system-users", "staff"] });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter((u) =>
      [u.first_name, u.last_name, u.email, roleLabel(u.role)].some((v) => v?.toLowerCase().includes(q)),
    );
  }, [staff, search]);

  // Sending can take a few seconds (the email is sent before the request returns)
  const [resendingId, setResendingId] = useState<string | null>(null);
  const resend = async (u: StaffUser) => {
    setResendingId(u.id);
    try {
      const res = await adminApi.triggerUserPasswordReset(u.id);
      onStatus({
        type: res.ok ? "success" : "error",
        text: res.ok ? `Reset link sent to ${u.email}.` : "Unable to send reset email.",
      });
    } catch {
      onStatus({ type: "error", text: "Unable to send reset email." });
    } finally {
      setResendingId(null);
    }
  };

  // Remove from school (membership only). Not allowed for yourself or the school's last admin.
  const [pendingRemove, setPendingRemove] = useState<StaffUser | null>(null);
  const [removing, setRemoving] = useState(false);
  const removeBlockedReason = (u: StaffUser) => (u.id === profile?.id ? "You can't remove yourself" : null);

  const confirmRemove = async () => {
    if (!pendingRemove) return;
    const u = pendingRemove;
    setRemoving(true);
    try {
      const res = await usersApi.removeFromSchool(u.id);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload?.message || "Unable to remove this person.");
      onStatus({ type: "success", text: `${u.first_name} ${u.last_name} was removed from this school.` });
      load();
    } catch (err) {
      onStatus({ type: "error", text: err instanceof Error ? err.message : "Unable to remove this person." });
    } finally {
      setRemoving(false);
      setPendingRemove(null);
    }
  };

  // Support only: delete the whole account (restorable for 6 months)
  const isSupport = useCurrentRole() === "SUPER_ADMIN";
  const [editing, setEditing] = useState<StaffUser | null>(null);
  const [pendingDelete, setPendingDelete] = useState<StaffUser | null>(null);
  const confirmDelete = async ({ reason }: { reason: string }) => {
    if (!pendingDelete) return;
    const u = pendingDelete;
    const res = await lifecycleApi.deleteUser(u.id, reason);
    const payload = await res.json().catch(() => ({}));
    onStatus({
      type: res.ok ? "success" : "error",
      text: res.ok ? payload?.message || "Account deleted." : payload?.message || "Unable to delete this account.",
    });
    if (res.ok) {
      setPendingDelete(null);
      load();
    }
  };

  return (
    <Card className="border-slate-200">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Input
          placeholder="Search teachers and bursars..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <Button onClick={() => setOpen(true)} className="inline-flex items-center gap-2">
          <UserPlus className="h-4 w-4" />
          Add staff member
        </Button>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-left table-auto border-collapse">
            <thead>
              <tr className="bg-gray-100">
                <th className="px-3 py-2 text-sm font-medium">Name</th>
                <th className="px-3 py-2 text-sm font-medium">Email</th>
                <th className="px-3 py-2 text-sm font-medium">Role</th>
                <th className="px-3 py-2 text-sm font-medium">Status</th>
                <th className="px-3 py-2 text-sm font-medium">Created</th>
                <th className="px-3 py-2 text-sm font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && staff.length === 0 ? (
                [...Array(6)].map((_, i) => (
                  <tr key={i} className="border-t">
                    <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-24" /></td>
                    <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-32" /></td>
                    <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-16" /></td>
                    <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-20" /></td>
                    <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-28" /></td>
                    <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-28 ml-auto" /></td>
                  </tr>
                ))
              ) : error ? (
                <tr>
                  <td colSpan={6} className="text-red-500 text-xs py-4">{error}</td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                    No staff yet. Add your teachers and bursars so they can log in.
                  </td>
                </tr>
              ) : (
                filtered.map((u) => (
                  <tr key={u.id} className="border-t">
                    <td className="px-3 py-2">{u.first_name} {u.last_name}</td>
                    <td className="px-3 py-2">{u.email}</td>
                    <td className="px-3 py-2"><Badge variant="secondary">{roleLabel(u.role)}</Badge></td>
                    <td className="px-3 py-2">{u.is_active ? "Active" : "Inactive"}</td>
                    <td className="px-3 py-2">{new Date(u.created_at).toLocaleDateString()}</td>
                    <td className="px-3 py-2 text-right space-x-2 whitespace-nowrap">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => resend(u)}
                        disabled={resendingId === u.id}
                        className="inline-flex items-center gap-2"
                      >
                        {resendingId === u.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {resendingId === u.id ? "Sending..." : "Reset link"}
                      </Button>
                      {!isSupport && u.id !== profile?.id && (
                        <Button type="button" variant="outline" size="sm" onClick={() => setEditing(u)}>
                          Edit role
                        </Button>
                      )}
                      {!isSupport && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="text-red-600 hover:text-red-700"
                          onClick={() => setPendingRemove(u)}
                          disabled={!!removeBlockedReason(u)}
                          title={removeBlockedReason(u) ?? "Remove from this school"}
                        >
                          Remove
                        </Button>
                      )}
                      {isSupport && u.id !== profile?.id && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="text-red-700 border-red-200 hover:bg-red-50"
                          onClick={() => setPendingDelete(u)}
                          title="Delete the whole account (support only)"
                        >
                          Delete account
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </CardContent>

      <AddUserDialog
        open={open}
        onOpenChange={setOpen}
        title="Add staff member"
        submitLabel="Add staff member"
        roles={STAFF_ROLE_OPTIONS}
        onStatus={onStatus}
        onAdded={load}
      />

      <EditRoleDialog
        person={editing ? { id: editing.id, name: `${editing.first_name} ${editing.last_name}`, role: editing.role } : null}
        onClose={() => setEditing(null)}
        onStatus={onStatus}
        onChanged={() => {
          load();
          queryClient.invalidateQueries({ queryKey: ["system-users", "school-admins"] });
        }}
      />

      <ReasonDialog
        open={!!pendingDelete}
        title={pendingDelete ? `Delete ${pendingDelete.first_name} ${pendingDelete.last_name}'s account?` : ""}
        description="They're locked out of every school straight away and their sessions end. The account can be restored from Deleted Accounts for 6 months."
        confirmLabel="Delete account"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />

      <AlertDialog open={!!pendingRemove} onOpenChange={(o) => { if (!o) setPendingRemove(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove from this school?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingRemove
                ? `${pendingRemove.first_name} ${pendingRemove.last_name} will lose access to this school straight away. Their Atom account and any other schools they work at are not affected. You can add them back later with "Add staff member".`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRemove} disabled={removing} className="bg-red-600 hover:bg-red-700">
              {removing ? "Removing..." : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
