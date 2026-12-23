import { useCurrentRole } from "@/context/TenantContext";
import { OptimizedImage } from "@/components/common/OptimizedImage";
import { ImageUpload } from "@/components/common/ImageUpload";
import { useToast } from "@/hooks/use-toast";
import { errorMessage } from "@/lib/chat-stream";
import { Check, Copy, GraduationCap } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useStructure } from "@/context/StructureContext";
import { useAttendanceEnabled, useBillingEnabled, useTenant } from "@/context/TenantContext";
import { studentsApi, type PlacementHistoryEntry } from "@/lib/api";
import { useQuery } from "@tanstack/react-query";
import React from "react";
import { Input } from "@/components/ui/input";
import { StudentStatement } from "../Billing/StudentStatement";
import { GuardiansPanel } from "./GuardiansPanel";
import { EditStudentDialog } from "./EditStudentDialog";
import { PlacementDialog, type PlacementAction } from "./PlacementDialog";
import { takeStudentEditRequest } from "@/lib/student-edit-request";
import { Button } from "@/components/ui/button";
import { ArrowUpRight, LogOut, Pencil, Repeat } from "lucide-react";
import { LeaveDialog } from "./LeaveDialog";
import { useProfile } from "@/context/ProfileContext";
import { canAccessRoute, canManageSchoolSetup } from "@/lib/roles";
import { Skeleton } from "@/components/ui/skeleton";
import { useSchoolYears } from "@/hooks/use-school-years";
import { useStudentAttendance } from "@/hooks/use-attendance";

type StudentLoad = { ok: true; details: any } | { ok: false; error: string };
const studentLoads = new Map<string, Promise<StudentLoad>>();

/**
 * One request per student at a time: the effect that loads a student opened from the directory can
 * run twice before its "loading" state lands (React StrictMode, quick re-renders), so callers asking
 * for the same student while a request is in flight share it instead of sending another.
 */
function loadStudentOnce(schoolId: string, identity: string): Promise<StudentLoad> {
    const key = `${schoolId}:${identity}`;
    const pending = studentLoads.get(key);
    if (pending) return pending;
    const load = (async (): Promise<StudentLoad> => {
        try {
            const response = await studentsApi.studentDetails(schoolId, identity);
            if (!response.ok) return { ok: false, error: await errorMessage(response, "Couldn't load this student.") };
            return { ok: true, details: await response.json() };
        } catch {
            return { ok: false, error: "Couldn't load this student. Check your connection and try again." };
        } finally {
            studentLoads.delete(key);
        }
    })();
    studentLoads.set(key, load);
    return load;
}

/**
 * One student's details (the Student Details tab). A student is looked up by Student No or Reg No,
 * either here or from the directory's view/edit buttons, which set `studentDetails.identity`
 * with no details yet: this tab then loads them.
 */
const ViewStudent: React.FC = () => {
    const [loadError, setLoadError] = React.useState<string | null>(null);
    const [search, setSearch] = React.useState("");
    const currentRole = useCurrentRole();
    // Only admins add guardians; only admins and bursars see fees
    const canManage = canManageSchoolSetup(currentRole);
    const canSeeFees = canAccessRoute(currentRole, "/billing");
    const attendanceOn = useAttendanceEnabled();
    const canSeeAttendance = attendanceOn && canAccessRoute(currentRole, "/attendance");
    const { selectedTenant } = useTenant();
    const SHOW_BILLING = useBillingEnabled();
    const schoolId = selectedTenant?.id as string;
    const { studentDetails, setStudentDetails, structure } = useStructure();
    const { toast } = useToast();
    const [editing, setEditing] = React.useState(false);
    const [placing, setPlacing] = React.useState<PlacementAction | null>(null);
    const [leaving, setLeaving] = React.useState(false);

    // Opened from the directory's pencil button: show the edit form once this student has loaded
    React.useEffect(() => {
        if (!studentDetails.loading && takeStudentEditRequest(studentDetails.details?.student_no)) setEditing(true);
    }, [studentDetails.loading, studentDetails.details?.student_no]);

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
        setLoadError(null);
        setStudentDetails({ identity, details: studentDetails.identity === identity ? studentDetails.details : null, loading: true });
        const result = await loadStudentOnce(schoolId, identity);
        if (result.ok) {
            setStudentDetails({ identity, details: result.details, loading: false });
        } else {
            setLoadError(result.error);
            setStudentDetails({ identity, details: {}, loading: false });
        }
    };

    const identity = studentDetails.identity;
    // Opened from the directory (identity set, nothing loaded yet): load that student
    React.useEffect(() => {
        if (schoolId && identity && studentDetails.details === null && !studentDetails.loading) void fetchStudentDetails(identity);
        setSearch(identity ?? "");
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [schoolId, identity, studentDetails.details, studentDetails.loading]);

    return (
        <Card className="border-slate-200 w-full">
            <CardContent className="p-6">
                <div className="flex flex-col items-center justify-center w-full">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (search.trim()) void fetchStudentDetails(search.trim());
                        }}
                        className="flex w-full max-w-sm flex-row items-center gap-2"
                    >
                        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Student No or Reg No" disabled={studentDetails.loading} />
                        <Button type="submit" disabled={studentDetails.loading || !search.trim()}>
                            {studentDetails.loading ? "Looking up…" : "Look up"}
                        </Button>
                    </form>
                    {/* Loader whenever nothing is on screen yet; after an error details is {} (truthy), so check for an empty object too */}
                    {studentDetails.loading && (!studentDetails.details || Object.keys(studentDetails.details).length === 0) && (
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
                            {identity ? (
                                <>
                                    <h3 className="text-lg font-semibold text-slate-900">Couldn't find {identity}</h3>
                                    <p className="text-slate-500 max-w-sm mt-2">{loadError ?? "No student has this Student No or Reg No."}</p>
                                </>
                            ) : (
                                <>
                                    <h3 className="text-lg font-semibold text-slate-900">Look up a student</h3>
                                    <p className="text-slate-500 max-w-sm mt-2">Enter their Student No or Reg No above, or open one from the Student Directory.</p>
                                </>
                            )}
                        </div>
                    )}
                    {/* The details (and fees) scroll inside the card; the lookup stays at the top */}
                    <div className="mt-8 w-full lg:max-h-[calc(100vh-20rem)] lg:overflow-y-auto lg:pr-1">
                    {studentDetails.details && Object.keys(studentDetails.details).length > 0 && (
                        <div className="w-full space-y-4">
                            {/* Who: photo, name, where they stand, their numbers and the Edit button */}
                            <div className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
                                {canManage ? (
                                    <ImageUpload
                                        kind="STUDENT_PHOTO"
                                        value={studentDetails.details.avatar_url}
                                        onChange={savePhoto}
                                        size={96}
                                        shape="circle"
                                        variant="badge"
                                        placeholder={
                                            <span className="text-3xl text-slate-400 font-bold">
                                                {studentDetails.details.first_name?.charAt(0)}
                                                {studentDetails.details.last_name?.charAt(0)}
                                            </span>
                                        }
                                    />
                                ) : (
                                    <div className="w-20 h-20 shrink-0 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden">
                                        {studentDetails.details.avatar_url ? (
                                            <OptimizedImage src={studentDetails.details.avatar_url} width={80} faces priority alt="" className="w-full h-full object-cover rounded-full" />
                                        ) : (
                                            <span className="text-3xl text-slate-400 font-bold">
                                                {studentDetails.details.first_name?.charAt(0)}
                                                {studentDetails.details.last_name?.charAt(0)}
                                            </span>
                                        )}
                                    </div>
                                )}
                                <div className="min-w-0 flex-1 text-left">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h2 className="text-xl font-semibold text-slate-900">{studentDetails.details.first_name} {studentDetails.details.last_name}</h2>
                                        <StandingBadge student={studentDetails.details} />
                                    </div>
                                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
                                        <span>
                                            Student No <span className="font-semibold text-slate-800">{orDash(studentDetails.details.student_no)}</span>
                                            {studentDetails.details.student_no && <CopyButton value={studentDetails.details.student_no} />}
                                        </span>
                                        <span>Reg No <span className="font-medium text-slate-800">{orDash(studentDetails.details.reg_no)}</span></span>
                                        {studentDetails.details.current_enrollment?.status === "active" && (
                                            <span>
                                                {studentDetails.details.current_enrollment.classroom_definition.name} · {studentDetails.details.current_enrollment.academic_year.name}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                {canManage && (
                                    <Button variant="outline" size="sm" className="self-start sm:self-center" onClick={() => setEditing(true)}>
                                        <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit details
                                    </Button>
                                )}
                            </div>

                            {/* Details | Class | Guardians, side by side on wide screens */}
                            <div className="grid gap-4 text-left lg:grid-cols-3 lg:items-start">
                                <Panel title="Details">
                                    <StudentFacts student={studentDetails.details} />
                                </Panel>
                                <div className="space-y-4">
                                    <CurrentClass
                                        enrollment={studentDetails.details.current_enrollment}
                                        onPlace={canManage ? setPlacing : undefined}
                                        onLeave={canManage ? () => setLeaving(true) : undefined}
                                    />
                                    <Panel title="Class history">
                                        <ClassHistory studentId={studentDetails.details.id} refreshKey={studentDetails.details.current_enrollment?.id ?? ""} />
                                    </Panel>
                                    {canSeeAttendance && (
                                        <Panel title="Attendance this term">
                                            <StudentAttendancePanel schoolId={schoolId} studentId={studentDetails.details.id} />
                                        </Panel>
                                    )}
                                </div>
                                <Panel>
                                    <GuardiansPanel
                                        studentId={studentDetails.details.id}
                                        studentName={`${studentDetails.details.first_name ?? ""} ${studentDetails.details.last_name ?? ""}`.trim()}
                                        guardians={studentDetails.details.guardians ?? []}
                                        canManage={canManage}
                                        onChanged={() => fetchStudentDetails(identity)}
                                    />
                                </Panel>
                            </div>
                        </div>
                    )}
                    {SHOW_BILLING && canSeeFees && studentDetails.details?.id && !studentDetails.loading && (
                        <div className="mt-4 w-full rounded-lg border border-slate-200 bg-white p-5 shadow-sm text-left">
                            <StudentStatement studentId={studentDetails.details.id} />
                        </div>
                    )}
                    </div>
                </div>
            </CardContent>
            {editing && studentDetails.details?.id && (
                <EditStudentDialog
                    student={studentDetails.details}
                    onClose={() => setEditing(false)}
                    onSaved={async (studentNo) => {
                        // Reload by the (possibly new) Student No
                        await fetchStudentDetails(studentNo || identity);
                    }}
                />
            )}
            {leaving && studentDetails.details?.current_enrollment?.status === "active" && (
                <LeaveDialog
                    schoolId={schoolId}
                    student={studentDetails.details}
                    className={studentDetails.details.current_enrollment.classroom_definition.name}
                    joinedOn={studentDetails.details.current_enrollment.start_date}
                    onClose={() => setLeaving(false)}
                    onDone={() => fetchStudentDetails(identity)}
                />
            )}
            {placing && studentDetails.details?.current_enrollment && (
                <PlacementDialog
                    action={placing}
                    schoolId={schoolId}
                    student={studentDetails.details}
                    enrollment={studentDetails.details.current_enrollment}
                    years={(structure?.years ?? []) as any}
                    classes={(structure?.definitionsOptions ?? []) as any}
                    onClose={() => setPlacing(null)}
                    onDone={() => fetchStudentDetails(identity)}
                />
            )}
        </Card>
    );
};

interface CurrentEnrollment {
    id: string;
    /** "completed": their last class was finished (e.g. Senior 4 ends O-Level) and they're not in a class now */
    status?: "active" | "completed" | "left";
    /** Why they left (when status is "left") */
    leftReason?: string | null;
    end_date?: string | null;
    start_date: string;
    type: string | null;
    classroom_definition: { id: string; name: string; level: string | null };
    academic_year: { id: string; name: string; start_date: string; end_date: string; status: string };
}

const fmtDate = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** The class the student is enrolled in now (or most recently). */
function CurrentClass({
    enrollment,
    onPlace,
    onLeave,
}: {
    enrollment?: CurrentEnrollment | null;
    onPlace?: (action: PlacementAction) => void;
    onLeave?: () => void;
}) {
    return (
        <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm shadow-sm">
            <div className="mb-3 flex items-center gap-2 font-semibold text-slate-700">
                <GraduationCap className="h-4 w-4 text-primary" /> Current class
            </div>
            {!enrollment ? (
                <p className="text-slate-500">Not enrolled in a class yet.</p>
            ) : enrollment.status === "left" ? (
                <div className="space-y-1">
                    <p className="font-semibold text-slate-800">Left the school</p>
                    <p className="text-slate-500">
                        Was in {enrollment.classroom_definition.name} ({enrollment.academic_year.name})
                        {enrollment.end_date ? ` until ${fmtDate(enrollment.end_date)}` : ""}.
                    </p>
                    {enrollment.leftReason && <p className="text-slate-600">{enrollment.leftReason}</p>}
                </div>
            ) : enrollment.status === "completed" ? (
                <div className="space-y-1">
                    <p className="font-semibold text-indigo-700">
                        Completed {enrollment.classroom_definition.name}
                        {enrollment.classroom_definition.level ? ` (end of ${enrollment.classroom_definition.level})` : ""}
                    </p>
                    <p className="text-slate-500">
                        {enrollment.academic_year.name}
                        {enrollment.end_date ? ` · ${fmtDate(enrollment.end_date)}` : ""}. Not in a class now; enroll them into a class to continue.
                    </p>
                </div>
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
            {enrollment && enrollment.status === "active" && onPlace && (
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 sm:flex sm:flex-wrap">
                    {/* One row on every screen: three equal buttons on phones, natural widths from sm up */}
                    <Button size="sm" variant="outline" className="px-2 sm:px-3" onClick={() => onPlace("promote")}>
                        <ArrowUpRight className="mr-1.5 h-3.5 w-3.5" /> Promote
                    </Button>
                    <Button size="sm" variant="ghost" className="px-2 sm:px-3" onClick={() => onPlace("retain")}>
                        <Repeat className="mr-1.5 h-3.5 w-3.5" /> Retain
                    </Button>
                    {onLeave && (
                        <Button size="sm" variant="ghost" className="px-2 text-slate-500 hover:text-red-700 sm:ml-auto sm:px-3" onClick={onLeave}>
                            <LogOut className="mr-1.5 h-3.5 w-3.5" /> <span className="sm:hidden">Mark left</span><span className="hidden sm:inline">Mark as left</span>
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
}

/** Every class move for this student, newest first, with who made it. */
function ClassHistory({ studentId, refreshKey }: { studentId: string; refreshKey: string }) {
    const { data, isLoading } = useQuery({
        queryKey: ["placement-history", studentId, refreshKey],
        enabled: !!studentId,
        queryFn: async (): Promise<PlacementHistoryEntry[]> => {
            const res = await studentsApi.placementHistory(studentId);
            if (!res.ok) throw new Error("Couldn't load the class history.");
            return res.json();
        },
    });
    if (isLoading) return <p className="text-sm text-slate-400">Loading…</p>;
    if (!data?.length) return <p className="text-sm text-slate-500">No class moves yet. Promotions, repeats and leaving show here.</p>;
    const verb = (e: PlacementHistoryEntry) =>
        e.action === "PROMOTE"
            ? `Promoted from ${e.fromClass} (${e.fromYear}) to ${e.toClass} (${e.toYear})`
            : e.action === "RETAIN"
              ? `Repeats ${e.fromClass}: ${e.fromYear} → ${e.toYear}`
              : e.action === "LEAVE"
                ? `Left the school from ${e.fromClass} (${e.fromYear})`
                : `Completed ${e.fromClass} (${e.fromYear})`;
    return (
        <div className="text-sm">
            <ol className="space-y-2 border-l border-slate-200 pl-4">
                {data.map((e) => (
                    <li key={e.id} className="relative">
                        <span className={`absolute -left-[1.3rem] top-1.5 h-2 w-2 rounded-full ${e.undoneAt ? "bg-slate-300" : "bg-emerald-500"}`} />
                        <p className={e.undoneAt ? "text-slate-400 line-through" : "text-slate-900"}>{verb(e)}</p>
                        <p className="text-xs text-slate-500">
                            From {fmtDate(e.effectiveDate)}
                            {e.by ? ` · by ${e.by}` : ""} · recorded {fmtDate(e.at)}
                            {e.note ? ` · “${e.note}”` : ""}
                        </p>
                        {e.undoneAt && (
                            <p className="text-xs text-slate-500">Undone {fmtDate(e.undoneAt)}{e.undoneBy ? ` by ${e.undoneBy}` : ""}</p>
                        )}
                    </li>
                ))}
            </ol>
        </div>
    );
}

const MISSED_LABEL: Record<string, string> = { ABSENT: "Absent", LATE: "Late", EXCUSED: "Excused" };

/** The current term's attendance totals and the days the student wasn't simply present. */
function StudentAttendancePanel({ schoolId, studentId }: { schoolId: string; studentId: string }) {
    const sy = useSchoolYears(schoolId);
    const yearId = sy.currentYearId;
    const termId = sy.currentTermFor(yearId)?.id;
    const { data, isLoading, error } = useStudentAttendance(schoolId, studentId, yearId || undefined, termId);
    if (sy.isLoading || isLoading) {
        return (
            <div className="space-y-2" aria-busy="true" aria-label="Loading attendance">
                <Skeleton className="h-6 w-24" />
                <Skeleton className="h-4 w-full" />
            </div>
        );
    }
    if (!yearId) return <p className="text-sm text-slate-500">No academic year set up yet.</p>;
    if (error) return <p className="text-sm text-red-600">{(error as Error).message}</p>;
    if (!data?.days) return <p className="text-sm text-slate-500">No registers taken for this student this term.</p>;
    const missed = data.marks.filter((m) => m.status !== "PRESENT");
    return (
        <div className="space-y-3 text-sm">
            <div className="flex items-baseline gap-2">
                <span className={`text-2xl font-semibold ${data.rate !== null && data.rate < 80 ? "text-red-600" : "text-slate-900"}`}>{data.rate}%</span>
                <span className="text-slate-500">of {data.days} day{data.days === 1 ? "" : "s"} marked</span>
            </div>
            <p className="text-slate-600">
                Present {data.present} · Late {data.late} · Absent {data.absent} · Excused {data.excused}
            </p>
            {missed.length > 0 && (
                <ul className="space-y-1 border-t border-slate-100 pt-2">
                    {missed.slice(0, 5).map((m) => (
                        <li key={m.date} className="flex justify-between gap-3">
                            <span className="text-slate-700">{fmtDate(m.date)}{m.note ? ` · “${m.note}”` : ""}</span>
                            <span className={m.status === "ABSENT" ? "text-red-600" : "text-slate-500"}>{MISSED_LABEL[m.status]}</span>
                        </li>
                    ))}
                    {missed.length > 5 && <li className="text-xs text-slate-500">and {missed.length - 5} more</li>}
                </ul>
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

/** A titled white box for one part of the student's page. */
function Panel({ title, children }: { title?: string; children: React.ReactNode }) {
    return (
        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            {title && <h3 className="mb-3 text-sm font-semibold text-slate-700">{title}</h3>}
            {children}
        </div>
    );
}

/** Where the student stands: in a class, finished their level, left, or not active. */
function StandingBadge({ student }: { student: any }) {
    const e = student.current_enrollment;
    if (e?.status === "left") return <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">Left the school</span>;
    if (e?.status === "completed")
        return (
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                Completed {e.classroom_definition.level ?? e.classroom_definition.name}
            </span>
        );
    if (!e) return <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">Not in a class</span>;
    return student.status === "active" ? (
        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Active</span>
    ) : (
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">Inactive</span>
    );
}
