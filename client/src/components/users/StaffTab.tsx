import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { adminApi, usersApi } from "@/lib/api";
import { roleLabel, STAFF_ROLE_OPTIONS } from "@/lib/roles";
import { UserPlus } from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { fetchJson, REFRESH_ON_OPEN } from "@/lib/fetch-json";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useMemo, useState } from "react";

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

/** Random throwaway password; the new user sets their own via the emailed reset link. */
function tempPassword() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
}

const emptyForm = { firstName: "", lastName: "", email: "", phone: "", role: "TEACHER" };

export function StaffTab({ onStatus }: { onStatus: (s: { type: "success" | "error"; text: string }) => void }) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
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

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await usersApi.create({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        role: form.role,
        password: tempPassword(),
        ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = Array.isArray(payload?.message) ? payload.message.join(", ") : payload?.message;
        throw new Error(msg || "Unable to add staff member.");
      }

      // Email the new user a link to choose their own password
      const reset = await adminApi.triggerUserPasswordReset(payload.id);
      onStatus({
        type: reset.ok ? "success" : "error",
        text: reset.ok
          ? `${form.firstName} was added as ${roleLabel(form.role)}. We've emailed them a link to set their password.`
          : `${form.firstName} was added, but the set-password email failed. Use "Reset link" to resend it.`,
      });
      setOpen(false);
      setForm(emptyForm);
      load();
    } catch (err) {
      onStatus({ type: "error", text: err instanceof Error ? err.message : "Unable to add staff member." });
    } finally {
      setSaving(false);
    }
  };

  const resend = async (u: StaffUser) => {
    const res = await adminApi.triggerUserPasswordReset(u.id);
    onStatus({
      type: res.ok ? "success" : "error",
      text: res.ok ? `Reset link sent to ${u.email}.` : "Unable to send reset email.",
    });
  };

  const set = (k: keyof typeof emptyForm) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <Card className="border-slate-200">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Input
          placeholder="Search by name, email or role..."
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
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-sm text-slate-500">Loading staff...</td>
                </tr>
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
                    <td className="px-3 py-2 text-right">
                      <Button type="button" variant="outline" size="sm" onClick={() => resend(u)}>
                        Reset link
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Add staff member</DialogTitle>
              <DialogDescription>
                They'll get an email with a link to set their own password.
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="staff-first">First name</Label>
                <Input id="staff-first" required value={form.firstName} onChange={set("firstName")} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="staff-last">Last name</Label>
                <Input id="staff-last" required value={form.lastName} onChange={set("lastName")} />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="staff-email">Email</Label>
              <Input id="staff-email" type="email" required value={form.email} onChange={set("email")} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="staff-phone">Phone (optional)</Label>
              <Input id="staff-phone" value={form.phone} onChange={set("phone")} />
            </div>
            <div className="space-y-1">
              <Label>Role</Label>
              <Select value={form.role} onValueChange={(v) => setForm((f) => ({ ...f, role: v }))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STAFF_ROLE_OPTIONS.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-slate-500">
                {STAFF_ROLE_OPTIONS.find((r) => r.value === form.role)?.description}
              </p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Adding..." : "Add staff member"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
