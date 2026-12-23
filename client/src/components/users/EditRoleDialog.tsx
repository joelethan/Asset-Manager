import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usersApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { roleLabel, SCHOOL_ADMIN_OPTION, STAFF_ROLE_OPTIONS } from "@/lib/roles";
import { FormEvent, useEffect, useState } from "react";

const ROLE_OPTIONS = [...STAFF_ROLE_OPTIONS, SCHOOL_ADMIN_OPTION];

/** Changes someone's role at the current school only. Their other schools keep their roles. */
export function EditRoleDialog({
  person,
  onClose,
  onStatus,
  onChanged,
}: {
  person: { id: string; name: string; role: string } | null;
  onClose: () => void;
  onStatus: (s: { type: "success" | "error"; text: string }) => void;
  onChanged: () => void;
}) {
  const [role, setRole] = useState(person?.role ?? "TEACHER");
  const [saving, setSaving] = useState(false);
  // Shown inside the dialog: the page's notice is hidden behind it
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (person) setRole(person.role);
    setError(null);
  }, [person]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!person) return;
    setSaving(true);
    setError(null);
    try {
      const res = await usersApi.changeRole(person.id, role);
      if (!res.ok) throw new Error(await errorMessage(res, "Unable to change the role."));
      onStatus({ type: "success", text: `${person.name} is now ${roleLabel(role)} at this school.` });
      onChanged();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to change the role.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!person} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Edit role</DialogTitle>
            <DialogDescription>
              {person
                ? `Change ${person.name}'s role at this school. Any other schools they work at keep their own role.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            <Label>Role at this school</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLE_OPTIONS.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-slate-500">{ROLE_OPTIONS.find((r) => r.value === role)?.description}</p>
          </div>
          {error && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || role === person?.role}>
              {saving ? "Saving..." : "Save role"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
