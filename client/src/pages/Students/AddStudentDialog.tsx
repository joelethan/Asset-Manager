import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { ImageUpload } from "@/components/common/ImageUpload";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateStudent } from "@/hooks/use-students";
import { useToast } from "@/hooks/use-toast";
import { todayYmd } from "./shared";

interface FormValues {
  firstName: string;
  lastName: string;
  gender: string;
  dateOfBirth: string; // YYYY-MM-DD from the date input
  phone: string;
  email: string;
  address: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?\d{10,}$/;
/** The backend takes DD-MM-YYYY */
const toApiDate = (ymd: string) => ymd.split("-").reverse().join("-");

/** Add one student (School Admins). Student and reg numbers are given automatically. */
export function AddStudentDialog({ schoolId, onClose }: { schoolId: string; onClose: () => void }) {
  const { toast } = useToast();
  const createStudent = useCreateStudent();
  const [photo, setPhoto] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ defaultValues: { firstName: "", lastName: "", gender: "", dateOfBirth: "", phone: "", email: "", address: "" } });
  const [first, last] = watch(["firstName", "lastName"]);

  const save = handleSubmit(async (v) => {
    try {
      const created = await createStudent.mutateAsync({
        schoolId,
        data: {
          firstName: v.firstName.trim(),
          lastName: v.lastName.trim(),
          dateOfBirth: toApiDate(v.dateOfBirth),
          ...(v.gender ? { gender: v.gender } : {}),
          ...(v.phone.trim() ? { phone: v.phone.replace(/[\s-]/g, "") } : {}),
          ...(v.email.trim() ? { email: v.email.trim() } : {}),
          ...(v.address.trim() ? { address: v.address.trim() } : {}),
          ...(photo ? { avatarUrl: photo } : {}),
        },
      });
      toast({ title: `${v.firstName.trim()} ${v.lastName.trim()} added`, description: created?.student_no ? `Student No ${created.student_no}` : undefined });
      onClose();
    } catch (e) {
      toast({ title: "Couldn't add the student", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    }
  });

  const error = (msg?: string) => (msg ? <p className="text-xs text-red-600">{msg}</p> : null);
  const optional = <span className="font-normal text-slate-400">(optional)</span>;
  const required = (what: string) => ({ validate: (v: string) => v.trim().length >= 2 || `Enter ${what} (at least 2 letters)` });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add a student</DialogTitle>
          <DialogDescription>Student and registration numbers are given automatically. To add many at once, use Student Uploads.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-5">
          <ImageUpload
            kind="STUDENT_PHOTO"
            value={photo}
            onChange={setPhoto}
            size={72}
            shape="circle"
            placeholder={<span className="text-sm font-medium text-slate-500">{(first?.[0] ?? "") + (last?.[0] ?? "")}</span>}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="a-first">First name</Label>
              <Input id="a-first" {...register("firstName", required("a first name"))} />
              {error(errors.firstName?.message)}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="a-last">Last name</Label>
              <Input id="a-last" {...register("lastName", required("a last name"))} />
              {error(errors.lastName?.message)}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="a-dob">Date of birth</Label>
              <Input id="a-dob" type="date" max={todayYmd()} {...register("dateOfBirth", { required: "Enter a date of birth" })} />
              {error(errors.dateOfBirth?.message)}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="a-gender">Gender {optional}</Label>
              <Controller
                name="gender"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="a-gender"><SelectValue placeholder="Choose…" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="a-phone">Phone {optional}</Label>
              <Input
                id="a-phone"
                type="tel"
                {...register("phone", { validate: (v) => { const p = v.replace(/[\s-]/g, ""); return !p || PHONE.test(p) || "Use at least 10 digits, optionally starting with +"; } })}
              />
              {error(errors.phone?.message)}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="a-email">Email {optional}</Label>
              <Input id="a-email" type="email" {...register("email", { validate: (v) => !v.trim() || EMAIL.test(v.trim()) || "Enter a valid email, or leave it blank" })} />
              {error(errors.email?.message)}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="a-address">Address {optional}</Label>
              <Input id="a-address" {...register("address")} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Adding…" : "Add student"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
