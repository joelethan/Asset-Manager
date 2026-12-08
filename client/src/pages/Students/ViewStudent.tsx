import { useCurrentRole } from "@/context/TenantContext";
import { OptimizedImage } from "@/components/common/OptimizedImage";
import { ImageUpload } from "@/components/common/ImageUpload";
import { useToast } from "@/hooks/use-toast";
import { errorMessage } from "@/lib/chat-stream";
import { Check, Copy, GraduationCap } from "lucide-react";
import SubmitButton from "@/components/common/SubmitButton";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useStructure } from "@/context/StructureContext";
import { useTenant } from "@/context/TenantContext";
import { studentsApi } from "@/lib/api";
import React from "react";
import { StudentStatement } from "../Billing/StudentStatement";
import { SHOW_BILLING } from "@/lib/features";
import { useProfile } from "@/context/ProfileContext";
import { canAccessRoute, canManageSchoolSetup } from "@/lib/roles";
import { Controller, useForm } from "react-hook-form";

const ViewStudent: React.FC = () => {
    const currentRole = useCurrentRole();
    // Only admins add guardians; only admins and bursars see fees
    const canManage = canManageSchoolSetup(currentRole);
    const canSeeFees = canAccessRoute(currentRole, "/billing");
    const { selectedTenant } = useTenant();
    const schoolId = selectedTenant?.id as string;
    const { studentDetails, setStudentDetails } = useStructure();
    const { toast } = useToast();

    /** Saves a newly uploaded photo (or removes it) and shows it straight away. */
    const savePhoto = async (url: string | null) => {
        const studentId = studentDetails.details?.id;
        if (!studentId) return;
        const res = await studentsApi.updatePhoto(studentId, url ?? "");
        if (!res.ok) {
            toast({ title: "Couldn't save the photo", description: await errorMessage(res, "Please try again."), variant: "destructive" });
            return;
        }
        setStudentDetails({ ...studentDetails, details: { ...studentDetails.details, avatar_url: url } });
        toast({ title: url ? "Photo saved" : "Photo removed" });
    };

    const fetchStudentDetails = async (identity: string) => {
        setStudentDetails({ identity, details: studentDetails.details, loading: true });
        try {
            const response = await studentsApi.studentDetails(schoolId, identity);
            const data = await response.json();
            if (data) {
                setStudentDetails({ identity, details: data, loading: false });
            } else {
                setStudentDetails({ identity, details: studentDetails.details, loading: false });
            }
        } catch (err: any) {
            setStudentDetails({ identity, details: studentDetails.details, loading: false });
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await fetchStudentDetails(studentDetails.identity);
    };

    // Guardian form state with react-hook-form
    const {
        register,
        handleSubmit: handleGuardianSubmit,
        reset,
        control,
        formState: { errors, isSubmitting, touchedFields, submitCount }
    } = useForm({
        mode: "onTouched",
        reValidateMode: "onChange"
    });
    const [guardianError, setGuardianError] = React.useState<string | null>(null);
    // const [guardianSuccess, setGuardianSuccess] = React.useState<string | null>(null);

    const onGuardianSubmit = async (data: any) => {
        setGuardianError(null);
        // setGuardianSuccess(null);
        try {
            const studentId = studentDetails.details?.id;
            if (!studentId) {
                setGuardianError("Student ID not found.");
                return;
            }
            const response = await studentsApi.addGuardian(studentId, {
                firstName: data.firstName,
                lastName: data.lastName,
                email: data.email,
                phone: data.phone,
                relation: data.relation
            });
            if (response.ok) {
                // setGuardianSuccess("Guardian added successfully!");
                reset();
                await fetchStudentDetails(studentDetails.identity);
            } else {
                setGuardianError("Failed to add guardian.");
            }
        } catch (err) {
            setGuardianError("Failed to add guardian.");
        }
    };

    return (
        <Card className="border-slate-200 w-full">
            <CardContent className="p-6">
                <div className="flex flex-col items-center justify-center w-full">
                    <form onSubmit={handleSubmit} className="flex flex-row items-center gap-4 w-full max-w-sm mx-auto">
                        <Input
                            value={studentDetails.identity}
                            onChange={e => setStudentDetails({ ...studentDetails, identity: e.target.value })}
                            placeholder="Enter Student No or Reg No"
                            className="w-full"
                            disabled={studentDetails.loading}
                        />
                        <SubmitButton loading={studentDetails.loading} disabled={!studentDetails.identity} />
                    </form>
                    {studentDetails.loading && !studentDetails.details && (
                        <div className="mt-8 w-full flex flex-col items-center justify-center min-h-[200px] text-center">
                            <svg className="animate-spin h-10 w-10 text-blue-400 mb-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"></path>
                            </svg>
                            <h3 className="text-lg font-semibold text-blue-700">Loading student details...</h3>
                        </div>
                    )}
                    {(!studentDetails.details || Object.keys(studentDetails.details).length === 0) && !studentDetails.loading && (
                        <div className="mt-8 w-full flex flex-col items-center justify-center min-h-[200px] text-center">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-slate-300 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12c0 4.97-4.03-9-9-9s-9-4.03-9-9 4.03-9 9-9 9 4.03 9 9z" /></svg>
                            <h3 className="text-lg font-semibold text-slate-900">No student data</h3>
                            <p className="text-slate-500 max-w-sm mt-2">Search for a student by entering their Student No or Reg No above.</p>
                        </div>
                    )}
                    {studentDetails.details && Object.keys(studentDetails.details).length > 0 && (
                        <div className="mt-8 w-full bg-white rounded-lg shadow border border-slate-200 p-6 flex flex-col md:flex-row gap-6">
                            <div className="flex flex-col md:w-1/3 w-full md:border-r md:border-slate-200 md:pr-6">
                                <div className="flex flex-col items-center mb-6 md:border-b md:border-slate-200 md:pb-3">
                                    {canManage ? (
                                        <div className="mb-3">
                                            <ImageUpload
                                                kind="STUDENT_PHOTO"
                                                value={studentDetails.details.avatar_url}
                                                onChange={savePhoto}
                                                size={160}
                                                shape="circle"
                                                variant="badge"
                                                placeholder={
                                                    <span className="text-5xl text-slate-400 font-bold">
                                                        {studentDetails.details.first_name?.charAt(0)}
                                                        {studentDetails.details.last_name?.charAt(0)}
                                                    </span>
                                                }
                                            />
                                        </div>
                                    ) : (
                                        <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden mb-3">
                                            {studentDetails.details.avatar_url ? (
                                                <OptimizedImage src={studentDetails.details.avatar_url} width={80} faces priority alt="" className="w-full h-full object-cover rounded-full" />
                                            ) : (
                                                <span className="text-4xl text-slate-400 font-bold">
                                                    {studentDetails.details.first_name?.charAt(0)}
                                                    {studentDetails.details.last_name?.charAt(0)}
                                                </span>
                                            )}
                                        </div>
                                    )}
                                    <div className="font-semibold text-lg text-slate-900 mt-2">{studentDetails.details.first_name} {studentDetails.details.last_name}</div>
                                    <div className="text-sm text-slate-500 mt-1">{studentDetails.details.status === "active" ? "Active" : "Inactive"}</div>
                                </div>
                                <CurrentClass enrollment={studentDetails.details.current_enrollment} />
                                <StudentFacts student={studentDetails.details} />
                            </div>
                            <div className="flex-1 md:w-2/3 w-full px-0 md:px-6">
                                <div className="mb-6">
                                    <span className="text-lg font-semibold text-slate-700">Guardians</span>
                                </div>
                                {studentDetails.details.guardians && studentDetails.details.guardians.length > 0 && (
                                    <div className="mb-6 overflow-x-auto">
                                        <table className="w-full text-left table-auto border-collapse">
                                            <thead>
                                                <tr className="bg-gray-100">
                                                    <th className="px-3 py-2 text-sm font-medium">Name</th>
                                                    <th className="px-3 py-2 text-sm font-medium">Relation</th>
                                                    <th className="px-3 py-2 text-sm font-medium">Email</th>
                                                    <th className="px-3 py-2 text-sm font-medium">Phone</th>
                                                    <th className="px-3 py-2 text-sm font-medium">Is Primary?</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {studentDetails.details.guardians.map((g: any, i: number) => (
                                                    <tr key={g.id || i} className="border-t">
                                                        <td className="px-3 py-2 text-sm">{`${g.first_name || ''} ${g.last_name || ''}`}</td>
                                                        <td className="px-3 py-2 text-sm">{g.relation}</td>
                                                        <td className="px-3 py-2 text-sm">{g.email}</td>
                                                        <td className="px-3 py-2 text-sm">{g.phone}</td>
                                                        <td className="px-3 py-2 text-sm">
                                                            {g.is_primary ? (
                                                                <span className="px-2 py-0.5 rounded bg-green-100 text-green-700 text-xs font-semibold border border-green-300">Primary</span>
                                                            ) : (
                                                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-xs font-semibold border border-slate-300">Not_Primary</span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                                {canManage && <form onSubmit={handleGuardianSubmit(onGuardianSubmit)} className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
                                    <div>
                                        <Input
                                            {...register("firstName", { required: "First name is required" })}
                                            placeholder="First Name"
                                            disabled={isSubmitting}
                                        />
                                        {errors.firstName && (touchedFields.firstName || submitCount > 0) && typeof errors.firstName.message === 'string' && (
                                            <span className="text-xs text-red-600">{errors.firstName.message}</span>
                                        )}
                                    </div>
                                    <div>
                                        <Input
                                            {...register("lastName", { required: "Last name is required" })}
                                            placeholder="Last Name"
                                            disabled={isSubmitting}
                                        />
                                        {errors.lastName && (touchedFields.lastName || submitCount > 0) && typeof errors.lastName.message === 'string' && (
                                            <span className="text-xs text-red-600">{errors.lastName.message}</span>
                                        )}
                                    </div>
                                    <div>
                                        <Input
                                            {...register("email", { required: "Email is required", pattern: { value: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, message: "Invalid email address" } })}
                                            placeholder="Email"
                                            type="email"
                                            disabled={isSubmitting}
                                        />
                                        {errors.email && (touchedFields.email || submitCount > 0) && typeof errors.email.message === 'string' && (
                                            <span className="text-xs text-red-600">{errors.email.message}</span>
                                        )}
                                    </div>
                                    <div>
                                        <Input
                                            {...register("phone", { required: "Phone is required", pattern: { value: /^\d{10,}$/, message: "Invalid phone number" } })}
                                            placeholder="Phone"
                                            disabled={isSubmitting}
                                        />
                                        {errors.phone && (touchedFields.phone || submitCount > 0) && typeof errors.phone.message === 'string' && (
                                            <span className="text-xs text-red-600">{errors.phone.message}</span>
                                        )}
                                    </div>
                                    <div className="col-span-1 md:col-span-2">
                                        <Controller
                                            name="relation"
                                            control={control}
                                            rules={{ required: "Relation is required" }}
                                            render={({ field }) => (
                                                <Select
                                                    value={field.value || ""}
                                                    onValueChange={field.onChange}
                                                    disabled={isSubmitting}
                                                >
                                                    <SelectTrigger id="relation">
                                                        <SelectValue placeholder="Select Relation" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="Mother">Mother</SelectItem>
                                                        <SelectItem value="Father">Father</SelectItem>
                                                        <SelectItem value="Guardian">Guardian</SelectItem>
                                                        <SelectItem value="Other">Other</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            )}
                                        />
                                        {errors.relation && (touchedFields.relation || submitCount > 0) && typeof errors.relation.message === 'string' && (
                                            <span className="text-xs text-red-600">{errors.relation.message}</span>
                                        )}
                                    </div>
                                    <div className="col-span-1 md:col-span-2 flex justify-end">
                                        <SubmitButton loading={isSubmitting} />
                                    </div>
                                </form>}
                                {guardianError && <p className="text-red-600 mt-2">{guardianError}</p>}
                                {/* {guardianSuccess && <p className="text-green-600 mt-2">{guardianSuccess}</p>} */}
                            </div>
                        </div>
                    )}
                    {SHOW_BILLING && canSeeFees && studentDetails.details?.id && !studentDetails.loading && (
                        <div className="mt-6 w-full rounded-lg border border-slate-200 bg-white p-6 shadow">
                            <StudentStatement studentId={studentDetails.details.id} />
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
    );
};

interface CurrentEnrollment {
    start_date: string;
    type: string | null;
    classroom_definition: { name: string; level: string | null };
    academic_year: { name: string; start_date: string; end_date: string; status: string };
}

const fmtDate = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** The class the student is enrolled in now (or most recently). */
function CurrentClass({ enrollment }: { enrollment?: CurrentEnrollment | null }) {
    return (
        <div className="mb-6 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="mb-3 flex items-center gap-2 font-semibold text-slate-700">
                <GraduationCap className="h-4 w-4 text-primary" /> Current class
            </div>
            {!enrollment ? (
                <p className="text-slate-500">Not enrolled in a class yet.</p>
            ) : (
                <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-2">
                    <dt className="text-slate-500">Class</dt>
                    <dd className="font-semibold text-slate-900">{enrollment.classroom_definition.name}</dd>
                    {enrollment.classroom_definition.level && (
                        <>
                            <dt className="text-slate-500">Level</dt>
                            <dd className="text-slate-900">{enrollment.classroom_definition.level}</dd>
                        </>
                    )}
                    <dt className="text-slate-500">Academic year</dt>
                    <dd className="text-slate-900">
                        {enrollment.academic_year.name}
                        <span className="block text-xs text-slate-500">
                            {fmtDate(enrollment.academic_year.start_date)} – {fmtDate(enrollment.academic_year.end_date)}
                        </span>
                    </dd>
                    <dt className="text-slate-500">Enrolled since</dt>
                    <dd className="text-slate-900">{fmtDate(enrollment.start_date)}</dd>
                    {enrollment.type && (
                        <>
                            <dt className="text-slate-500">Joined by</dt>
                            <dd className="capitalize text-slate-900">{enrollment.type}</dd>
                        </>
                    )}
                </dl>
            )}
        </div>
    );
}

/** "—" for anything missing, so an empty value never looks like a bug. */
const orDash = (v: unknown) => (v === null || v === undefined || String(v).trim() === "" ? "—" : String(v));

/** "MALE" / "male" → "Male" */
const titleCase = (v?: string | null) => (v ? v.charAt(0).toUpperCase() + v.slice(1).toLowerCase() : v);

/** Whole years between a date of birth and today. */
function ageOn(dob: string, now = new Date()) {
    const d = new Date(dob);
    let age = now.getFullYear() - d.getFullYear();
    if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) age--;
    return age;
}

/** One label/value row, in the same two-column layout as "Current class". */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <>
            <dt className="text-slate-500">{label}</dt>
            <dd className="min-w-0 break-words text-slate-900">{children}</dd>
        </>
    );
}

function Section({ title, children }: { title?: string; children: React.ReactNode }) {
    return (
        <div>
            {title && <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</h4>}
            <dl className="grid grid-cols-[6.5rem,1fr] gap-x-3 gap-y-2">{children}</dl>
        </div>
    );
}

function CopyButton({ value }: { value: string }) {
    const [copied, setCopied] = React.useState(false);
    return (
        <button
            type="button"
            onClick={async () => {
                await navigator.clipboard.writeText(value).catch(() => undefined);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
            }}
            className="ml-1.5 inline-flex align-middle text-slate-400 hover:text-slate-700"
            aria-label={`Copy ${value}`}
            title="Copy"
        >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
    );
}

/** The student's details, grouped: identity, personal, contact, then when the record changed. */
function StudentFacts({ student }: { student: any }) {
    const dob = student.date_of_birth as string | undefined;
    return (
        <div className="w-full space-y-5 text-sm">
            <Section>
                <Field label="Student No">
                    <span className="font-semibold">{orDash(student.student_no)}</span>
                    {student.student_no && <CopyButton value={student.student_no} />}
                </Field>
                <Field label="Reg No">{orDash(student.reg_no)}</Field>
            </Section>

            <Section title="Personal">
                <Field label="Gender">{orDash(titleCase(student.gender))}</Field>
                <Field label="Born">
                    {dob ? (
                        <>
                            {fmtDate(dob)} <span className="text-slate-500">({ageOn(dob)} yrs)</span>
                        </>
                    ) : (
                        "—"
                    )}
                </Field>
                <Field label="Religion">{orDash(student.religion)}</Field>
            </Section>

            <Section title="Contact">
                <Field label="Phone">
                    {student.phone ? (
                        <a href={`tel:${student.phone}`} className="text-primary hover:underline">{student.phone}</a>
                    ) : (
                        "—"
                    )}
                </Field>
                <Field label="Email">
                    {student.email ? (
                        <a href={`mailto:${student.email}`} className="text-primary hover:underline">{student.email}</a>
                    ) : (
                        "—"
                    )}
                </Field>
                <Field label="Address">{orDash(student.address)}</Field>
            </Section>

            {(student.created_at || student.updated_at) && (
                <p className="border-t border-slate-100 pt-3 text-xs text-slate-400">
                    {student.created_at && <>Added {fmtDate(student.created_at)}</>}
                    {student.created_at && student.updated_at && " · "}
                    {student.updated_at && <>Updated {fmtDate(student.updated_at)}</>}
                </p>
            )}
        </div>
    );
}

export default ViewStudent;
