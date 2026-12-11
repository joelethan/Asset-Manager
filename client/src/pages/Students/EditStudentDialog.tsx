import { useForm, Controller } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { studentsApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";

interface FormValues {
  firstName: string;
  lastName: string;
  gender: string;
  dateOfBirth: string; // yyyy-mm-dd (date input)
  religion: string;
  studentNo: string;
  regNo: string;
  phone: string;
  email: string;
  address: string;
}

const PHONE = /^\+?\d{10,}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const toInputDate = (iso?: string | null) => (iso ? new Date(iso).toISOString().slice(0, 10) : "");
/** The backend takes DD-MM-YYYY */
const toApiDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-");
  return `${d}-${m}-${y}`;
};

/** Correct a student's details. Only changed fields are sent. */
export function EditStudentDialog({ student, onClose, onSaved }: { student: any; onClose: () => void; onSaved: (studentNo: string) => void | Promise<void> }) {
  const { toast } = useToast();
  const initial: FormValues = {
    firstName: student.first_name ?? "",
    lastName: student.last_name ?? "",
    gender: student.gender ? String(student.gender).toLowerCase() : "",
    dateOfBirth: toInputDate(student.date_of_birth),
    religion: student.religion ?? "",
    studentNo: student.student_no ?? "",
    regNo: student.reg_no ?? "",
    phone: student.phone ?? "",
    email: student.email ?? "",
    address: student.address ?? "",
  };
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ defaultValues: initial });

  const save = handleSubmit(async (v) => {
    const changed = (k: keyof FormValues) => v[k].trim() !== initial[k].trim();

    // Student and reg numbers have their own endpoint
    if (changed("studentNo") || changed("regNo")) {
      const res = await studentsApi.updateIdentifiers(student.id, {
        ...(changed("studentNo") ? { studentNo: v.studentNo.trim() } : {}),
        ...(changed("regNo") ? { regNo: v.regNo.trim() } : {}),
      });
      if (!res.ok) {
        toast({ title: "Couldn't change the student or reg number", description: await errorMessage(res, "Please try again."), variant: "destructive" });
        return;
      }
    }

    const body: Record<string, string | null> = {};
    if (changed("firstName")) body.firstName = v.firstName.trim();
    if (changed("lastName")) body.lastName = v.lastName.trim();
    if (changed("gender")) body.gender = v.gender || null;
    if (changed("dateOfBirth")) body.dateOfBirth = toApiDate(v.dateOfBirth);
    if (changed("religion")) body.religion = v.religion.trim();
    if (changed("phone")) body.phone = v.phone.replace(/[\s-]/g, "");
    if (changed("email")) body.email = v.email.trim();
    if (changed("address")) body.address = v.address.trim();

    if (Object.keys(body).length) {
      const res = await studentsApi.update(student.id, body);
      if (!res.ok) {
        toast({ title: "Couldn't save the changes", description: await errorMessage(res, "Please try again."), variant: "destructive" });
        return;
      }
    }
    toast({ title: "Student details saved" });
    // The (possibly new) student number, so the page can follow it
    await onSaved(v.studentNo.trim() || initial.studentNo);
    onClose();
  });

  const error = (msg?: string) => (msg ? <p className="text-xs text-red-600">{msg}</p> : null);
  const optional = <span className="font-normal text-slate-400">(optional)</span>;
  const required = (label: string) => ({ validate: (v: string) => !!v.trim() || `Enter ${label}` });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit student details</DialogTitle>
          <DialogDescription>
            {student.first_name} {student.last_name} · {student.student_no}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-5">
          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Personal</legend>
            <div className="space-y-1.5">
              <Label htmlFor="s-first">First name</Label>
              <Input id="s-first" {...register("firstName", required("a first name"))} />
              {error(errors.firstName?.message)}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-last">Last name</Label>
              <Input id="s-last" {...register("lastName", required("a last name"))} />
              {error(errors.lastName?.message)}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-gender">Gender</Label>
              <Controller
                name="gender"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="s-gender">
                      <SelectValue placeholder="Choose…" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-dob">Date of birth</Label>
              <Input
                id="s-dob"
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                {...register("dateOfBirth", { required: "Enter a date of birth" })}
              />
              {error(errors.dateOfBirth?.message)}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="s-religion">Religion {optional}</Label>
              <Input id="s-religion" {...register("religion")} />
            </div>
          </fieldset>

          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">School numbers</legend>
            <div className="space-y-1.5">
              <Label htmlFor="s-no">Student No</Label>
              <Input id="s-no" {...register("studentNo", required("a student number"))} />
              {error(errors.studentNo?.message)}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-reg">Reg No {optional}</Label>
              <Input id="s-reg" {...register("regNo")} />
            </div>
          </fieldset>

          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Contact</legend>
            <div className="space-y-1.5">
              <Label htmlFor="s-phone">Phone {optional}</Label>
              <Input
                id="s-phone"
                type="tel"
                {...register("phone", {
                  validate: (v) => {
                    const p = v.replace(/[\s-]/g, "");
                    return !p || PHONE.test(p) || "Use at least 10 digits, optionally starting with +";
                  },
                })}
              />
              {error(errors.phone?.message)}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-email">Email {optional}</Label>
              <Input
                id="s-email"
                type="email"
                {...register("email", { validate: (v) => !v.trim() || EMAIL.test(v.trim()) || "Enter a valid email, or leave it blank" })}
              />
              {error(errors.email?.message)}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="s-address">Address {optional}</Label>
              <Input id="s-address" {...register("address")} />
            </div>
          </fieldset>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
