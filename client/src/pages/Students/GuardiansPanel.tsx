import { useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { Mail, MoreHorizontal, Phone, Plus, Star, UserRound, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { guardiansApi, studentsApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";

export interface Guardian {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  relation: string | null;
  is_primary: boolean | null;
}

interface Props {
  studentId: string;
  studentName: string;
  guardians: Guardian[];
  /** School Admins add, edit and remove guardians */
  canManage: boolean;
  /** Reload the student after a change */
  onChanged: () => void | Promise<void>;
}

const RELATIONS = ["Mother", "Father", "Guardian", "Other"];

/** The student's guardians as contact cards, primary contact first, with add/edit/remove for admins. */
export function GuardiansPanel({ studentId, studentName, guardians, canManage, onChanged }: Props) {
  const { toast } = useToast();
  const [editing, setEditing] = useState<Guardian | "new" | null>(null);
  const [removing, setRemoving] = useState<Guardian | null>(null);
  const sorted = [...guardians].sort((a, b) => Number(!!b.is_primary) - Number(!!a.is_primary));

  const run = async (res: Promise<Response>, ok: string, fail: string) => {
    const r = await res;
    if (!r.ok) {
      toast({ title: fail, description: await errorMessage(r, "Please try again."), variant: "destructive" });
      return false;
    }
    toast({ title: ok });
    await onChanged();
    return true;
  };

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-slate-700">Guardians</h3>
        {canManage && (
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="mr-1.5 h-4 w-4" /> Add guardian
          </Button>
        )}
      </div>

      {sorted.length === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed border-slate-300 px-6 py-10 text-center">
          <Users className="mb-3 h-8 w-8 text-slate-300" />
          <p className="font-medium text-slate-700">No guardians yet</p>
          <p className="mt-1 max-w-xs text-sm text-slate-500">
            {canManage ? "Add one so the school can reach this student's family." : "A School Admin can add guardians for this student."}
          </p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {sorted.map((g) => (
            <li
              key={g.id}
              className={`relative rounded-lg border bg-white p-4 text-sm ${g.is_primary ? "border-emerald-300 ring-1 ring-emerald-100" : "border-slate-200"}`}
            >
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                  <UserRound className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {g.first_name} {g.last_name}
                    </span>
                    {g.is_primary && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Primary contact</span>
                    )}
                  </div>
                  <div className="text-slate-500">{g.relation || "Relation not set"}</div>
                  <div className="mt-2 space-y-1">
                    {g.phone && (
                      <a href={`tel:${g.phone}`} className="flex items-center gap-2 text-primary hover:underline">
                        <Phone className="h-3.5 w-3.5" /> {g.phone}
                      </a>
                    )}
                    {g.email && (
                      <a href={`mailto:${g.email}`} className="flex min-w-0 items-center gap-2 text-primary hover:underline">
                        <Mail className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{g.email}</span>
                      </a>
                    )}
                  </div>
                </div>
                {canManage && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="-mr-2 -mt-1 h-8 w-8 text-slate-400" aria-label={`Actions for ${g.first_name}`}>
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {!g.is_primary && (
                        <DropdownMenuItem
                          onSelect={() =>
                            run(guardiansApi.setPrimary(studentId, g.id), `${g.first_name} is now the primary contact`, "Couldn't change the primary contact")
                          }
                        >
                          <Star className="mr-2 h-4 w-4" /> Make primary contact
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onSelect={() => setEditing(g)}>Edit details</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-red-600 focus:text-red-600" onSelect={() => setRemoving(g)}>
                        Remove from {studentName.split(" ")[0] || "student"}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <GuardianDialog
          guardian={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (values) => {
            const saved =
              editing === "new"
                ? await run(studentsApi.addGuardian(studentId, values), "Guardian added", "Couldn't add the guardian")
                : await run(
                    (async () => {
                      const res = await guardiansApi.update(editing.id, {
                        firstName: values.firstName,
                        lastName: values.lastName,
                        // Blank clears it (the backend keeps at least one way to reach them)
                        email: values.email ?? null,
                        phone: values.phone ?? null,
                      });
                      // The relation belongs to this student's link, so it's saved separately
                      if (res.ok && values.relation && values.relation !== editing.relation) {
                        return guardiansApi.updateRelation(studentId, editing.id, values.relation);
                      }
                      return res;
                    })(),
                    "Guardian updated",
                    "Couldn't update the guardian",
                  );
            if (saved) setEditing(null);
          }}
        />
      )}

      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {removing?.first_name} {removing?.last_name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              They will no longer be listed as a guardian of {studentName}. They stay on any other children's records.
              {removing?.is_primary && " Another guardian becomes the primary contact."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() =>
                removing && run(guardiansApi.removeFromStudent(studentId, removing.id), "Guardian removed", "Couldn't remove the guardian")
              }
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

interface FormValues {
  firstName: string;
  lastName: string;
  relation: string;
  phone: string;
  email: string;
}

/** Same rule as the backend: 10–15 digits, optional +, spaces and dashes allowed while typing. */
const PHONE = /^\+?\d{10,15}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const clean = (v: string) => v.trim() || undefined;

function GuardianDialog({
  guardian,
  onClose,
  onSave,
}: {
  guardian: Guardian | null;
  onClose: () => void;
  onSave: (values: { firstName: string; lastName: string; relation?: string; phone?: string; email?: string }) => Promise<void>;
}) {
  const isNew = !guardian;
  const {
    register,
    control,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    defaultValues: {
      firstName: guardian?.first_name ?? "",
      lastName: guardian?.last_name ?? "",
      relation: guardian?.relation ?? "",
      phone: guardian?.phone ?? "",
      email: guardian?.email ?? "",
    },
  });

  const submit = handleSubmit((v) =>
    onSave({
      firstName: v.firstName.trim(),
      lastName: v.lastName.trim(),
      relation: clean(v.relation),
      phone: clean(v.phone.replace(/[\s-]/g, "")),
      email: clean(v.email),
    }),
  );

  const error = (msg?: string) => (msg ? <p className="text-xs text-red-600">{msg}</p> : null);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isNew ? "Add guardian" : "Edit guardian"}</DialogTitle>
          <DialogDescription>A phone number or an email is needed so the school can reach them.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="g-first">First name</Label>
            <Input id="g-first" {...register("firstName", { required: "Enter a first name", validate: (v) => !!v.trim() || "Enter a first name" })} />
            {error(errors.firstName?.message)}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-last">Last name</Label>
            <Input id="g-last" {...register("lastName", { required: "Enter a last name", validate: (v) => !!v.trim() || "Enter a last name" })} />
            {error(errors.lastName?.message)}
          </div>
          {(
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="g-relation">Relation to the student</Label>
              <Controller
                name="relation"
                control={control}
                rules={{ required: "Choose a relation" }}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="g-relation">
                      <SelectValue placeholder="Choose…" />
                    </SelectTrigger>
                    <SelectContent>
                      {RELATIONS.map((r) => (
                        <SelectItem key={r} value={r}>
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {error(errors.relation?.message)}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="g-phone">Phone</Label>
            <Input
              id="g-phone"
              type="tel"
              placeholder="e.g. +256 701 234567"
              {...register("phone", {
                validate: (v) => {
                  const p = v.replace(/[\s-]/g, "");
                  if (!p) return getValues("email").trim() ? true : "Enter a phone number or an email";
                  return PHONE.test(p) || "Use 10–15 digits, optionally starting with +";
                },
              })}
            />
            {error(errors.phone?.message)}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-email">
              Email <span className="font-normal text-slate-400">(optional)</span>
            </Label>
            <Input
              id="g-email"
              type="email"
              {...register("email", { validate: (v) => !v.trim() || EMAIL.test(v.trim()) || "Enter a valid email, or leave it blank" })}
            />
            {error(errors.email?.message)}
          </div>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : isNew ? "Add guardian" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
