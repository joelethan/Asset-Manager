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
import { errorMessage } from "@/lib/chat-stream";
import { roleLabel, type RoleOption } from "@/lib/roles";
import { Loader2, UserCheck } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";

type Status = { type: "success" | "error"; text: string };

/** What the server says about an email before it's added (see the backend's email-lookup.logic) */
type Lookup =
  | { status: "new" }
  | { status: "existing"; firstName: string; lastName: string; hasPassword: boolean }
  | { status: "member"; firstName: string; lastName: string }
  | { status: "deleted" }
  | { status: "not_staff" }
  | { status: "invalid" };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Random throwaway password; the new user sets their own via the emailed reset link. */
function tempPassword() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
}

const emptyForm = (role: string) => ({ firstName: "", lastName: "", email: "", phone: "", role });

/** Why an email can't be added here, or null when it can */
function blockedReason(l: Lookup | null): string | null {
  if (!l) return null;
  switch (l.status) {
    case "member":
      return `${l.firstName} ${l.lastName} is already at this school. Change their role from the list instead.`;
    case "deleted":
      return "This email belongs to a deleted account. Contact Atom support to restore it.";
    case "not_staff":
      return "This email belongs to an account that can't be added as school staff. Use a different email.";
    default:
      return null;
  }
}

/**
 * Adds a user to the current school with one of `roles`. The email is checked first: a new email
 * creates an account (they get a set-password email); an email that already has an Atom account adds
 * that account back, under the name it already has, keeping their password.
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
      setLookup(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Check the email as it's typed (after a short pause), so the admin sees who they're adding
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [checking, setChecking] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const email = form.email.trim();
  useEffect(() => {
    setLookup(null);
    setLookupError(null);
    if (!open || !EMAIL.test(email)) {
      setChecking(false);
      return;
    }
    let cancelled = false;
    setChecking(true);
    const t = setTimeout(async () => {
      try {
        const res = await usersApi.lookup(email);
        if (!res.ok) {
          const msg = await errorMessage(res, "Couldn't check this email.");
          if (!cancelled) setLookupError(msg);
          return;
        }
        const body = (await res.json()) as Lookup;
        if (!cancelled) setLookup(body);
      } catch {
        // Not fatal: adding still works, and the server makes the same decision
        if (!cancelled) setLookup(null);
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [email, open]);

  const existing = lookup?.status === "existing" ? lookup : null;
  const blocked = blockedReason(lookup);

  const close = () => {
    onOpenChange(false);
    onAdded();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (blocked) return;
    setSaving(true);
    setError(null);
    try {
      const res = await usersApi.create({
        // An existing account keeps its own name; send it so the request is still complete
        firstName: existing ? existing.firstName : form.firstName.trim(),
        lastName: existing ? existing.lastName : form.lastName.trim(),
        email,
        role: form.role,
        password: tempPassword(),
        ...(!existing && form.phone.trim() ? { phone: form.phone.trim() } : {}),
      });
      // The backend's own reason (e.g. "User with this phone already exists", or each validation problem)
      if (!res.ok) throw new Error(await errorMessage(res, `Unable to add ${roleLabel(form.role).toLowerCase()}.`));
      const payload = await res.json().catch(() => ({}));

      if (payload.linked_existing) {
        // An existing account (e.g. someone removed earlier) was added back to this school
        const name = `${payload.first_name ?? existing?.firstName ?? form.firstName} ${payload.last_name ?? existing?.lastName ?? ""}`.trim();
        const login =
          payload.set_password_email_sent === undefined
            ? "They can sign in with their existing password."
            : payload.set_password_email_sent
              ? "They haven't set a password yet, so we've emailed them a link to set one."
              : 'They haven\'t set a password yet and the set-password email failed. Use "Resend invite" in the list to try again.';
        onStatus({
          type: payload.set_password_email_sent === false ? "error" : "success",
          text: `${name} was added back to this school as ${roleLabel(form.role)}. ${login}`,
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
          : `${form.firstName} was added, but the set-password email failed. Use "Resend invite" in the list to try again.`,
      });
      close();
    } catch (err) {
      setError(err instanceof Error && err.message !== "Failed to fetch" ? err.message : "Couldn't reach Atom. Check your connection and try again.");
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
            <DialogDescription>Start with their email. We'll check whether they already have an Atom account.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            <Label htmlFor="add-user-email">Email</Label>
            <div className="relative">
              <Input id="add-user-email" type="email" required autoFocus value={form.email} onChange={set("email")} />
              {checking && <Loader2 className="absolute right-2.5 top-2.5 h-4 w-4 animate-spin text-slate-400" aria-label="Checking email" />}
            </div>
          </div>

          {existing ? (
            <div className="flex gap-3 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900" role="status">
              <UserCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">
                  {existing.firstName} {existing.lastName} already has an Atom account.
                </p>
                <p className="mt-0.5">
                  They'll be added to this school under that name
                  {existing.hasPassword ? " and sign in with their existing password." : ", and we'll email them a link to set their password."}
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="add-user-first">First name</Label>
                  <Input id="add-user-first" required={!blocked} value={form.firstName} onChange={set("firstName")} disabled={!!blocked} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="add-user-last">Last name</Label>
                  <Input id="add-user-last" required={!blocked} value={form.lastName} onChange={set("lastName")} disabled={!!blocked} />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="add-user-phone">Phone (optional)</Label>
                <Input id="add-user-phone" value={form.phone} onChange={set("phone")} disabled={!!blocked} />
              </div>
            </>
          )}

          {roles.length > 1 && (
            <div className="space-y-1">
              <Label>Role at this school</Label>
              <Select value={form.role} onValueChange={(v) => setForm((f) => ({ ...f, role: v }))} disabled={!!blocked}>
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
          {lookupError && !blocked && !error && (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {lookupError} You can still add them; Atom checks the email again when you do.
            </p>
          )}
          {(blocked || error) && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {blocked ?? error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || checking || !!blocked}>
              {saving ? "Adding..." : existing ? `Add ${existing.firstName} back` : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
