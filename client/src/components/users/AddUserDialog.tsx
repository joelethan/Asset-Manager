import { Button } from "@/components/ui/button";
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
import { usersApi } from "@/lib/api";
import { roleLabel, type RoleOption } from "@/lib/roles";
import { FormEvent, useEffect, useState } from "react";

type Status = { type: "success" | "error"; text: string };

/** Random throwaway password; the new user sets their own via the emailed reset link. */
function tempPassword() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
}

const emptyForm = (role: string) => ({ firstName: "", lastName: "", email: "", phone: "", role });

/**
 * Adds a user to the current school with one of `roles`. New users get a set-password email;
 * an existing account with the same email is linked to the school instead (they keep their password).
 */
export function AddUserDialog({
  open,
  onOpenChange,
  title,
  submitLabel,
  roles,
  onStatus,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  submitLabel: string;
  roles: RoleOption[];
  onStatus: (s: Status) => void;
  onAdded: () => void;
}) {
  const [form, setForm] = useState(emptyForm(roles[0].value));
  const [saving, setSaving] = useState(false);
  // Shown inside the dialog: the page's status message is hidden behind it while it's open
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm(emptyForm(roles[0].value));
      setError(null);
    }
  }, [open]);

  const close = () => {
    onOpenChange(false);
    onAdded();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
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
        throw new Error(msg || `Unable to add ${roleLabel(form.role).toLowerCase()}.`);
      }

      if (payload.linked_existing) {
        // An existing account (e.g. someone removed earlier) was added back to this school
        const name = payload.first_name ?? form.firstName;
        const role = payload.role_changed ? ` as ${roleLabel(form.role)}` : "";
        const login =
          payload.set_password_email_sent === undefined
            ? "They can log in with their existing password."
            : payload.set_password_email_sent
              ? "They haven't set a password yet, so we've emailed them a link to set one."
              : "They haven't set a password yet and the set-password email failed. Use \"Reset link\" to resend it.";
        onStatus({
          type: payload.set_password_email_sent === false ? "error" : "success",
          text: `${name} already had an Atom account and has been added back to this school${role}. ${login}`,
        });
        close();
        return;
      }

      // The backend emails new users a "set your password" link when it creates the account
      const sent = payload.set_password_email_sent !== false;
      onStatus({
        type: sent ? "success" : "error",
        text: sent
          ? `${form.firstName} was added as ${roleLabel(form.role)}. We've emailed them a link to set their password.`
          : `${form.firstName} was added, but the set-password email failed. Use "Reset link" to resend it.`,
      });
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add this person.");
    } finally {
      setSaving(false);
    }
  };

  const set = (k: keyof ReturnType<typeof emptyForm>) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>They'll get an email with a link to set their own password.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="add-user-first">First name</Label>
              <Input id="add-user-first" required value={form.firstName} onChange={set("firstName")} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="add-user-last">Last name</Label>
              <Input id="add-user-last" required value={form.lastName} onChange={set("lastName")} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="add-user-email">Email</Label>
            <Input id="add-user-email" type="email" required value={form.email} onChange={set("email")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="add-user-phone">Phone (optional)</Label>
            <Input id="add-user-phone" value={form.phone} onChange={set("phone")} />
          </div>
          {roles.length > 1 && (
            <div className="space-y-1">
              <Label>Role</Label>
              <Select value={form.role} onValueChange={(v) => setForm((f) => ({ ...f, role: v }))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-slate-500">{roles.find((r) => r.value === form.role)?.description}</p>
            </div>
          )}
          {error && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Adding..." : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
