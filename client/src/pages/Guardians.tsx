import { useUrlTab } from "@/hooks/use-url-tab";
import { useCurrentRole } from "@/context/TenantContext";
import { canManageSchoolSetup } from "@/lib/roles";
import SubmitButton from "@/components/common/SubmitButton";
import NoDataComponent from "@/components/common/NoDataComponent";
import { AppLayout } from "@/components/layout/AppLayout";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
    Select as ShadSelect,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTenant } from "@/context/TenantContext";
import { useDeleteGuardian, useGuardians, useSetPrimaryGuardian, useUpdateGuardian } from "@/hooks/use-guardians";
import { useStudents } from "@/hooks/use-students";
import { useToast } from "@/hooks/use-toast";
import { guardiansApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowDown, ArrowUp, Edit, Mail, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useStructure } from "@/context/StructureContext";
import { useLocation } from "wouter";
import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import Select from "react-select";
import { ClassMessageForm } from "./GuardianClassMessage";

interface StudentGuardian {
    id: string;
    relation?: string;
    is_primary?: boolean;
    student?: {
        id: string;
        first_name: string;
        last_name: string;
        student_no?: string;
        reg_no?: string;
    };
}

interface Guardian {
    id: string;
    first_name: string;
    last_name: string;
    email?: string;
    phone?: string;
    students: StudentGuardian[];
}

interface GuardianDetails {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
}

interface MessageFormData {
    studentId: string;
    type: string;
    category?: string;
    subject?: string;
    message: string;
}

interface SentMessage {
    id: string;
    type: string;
    category?: string | null;
    subject?: string | null;
    message: string;
    status: string;
    sent_at?: string | null;
    created_at: string;
}

const guardianName = (g: Pick<Guardian, "first_name" | "last_name">) => `${g.first_name ?? ""} ${g.last_name ?? ""}`.trim();
const studentName = (s?: StudentGuardian["student"]) => (s ? `${s.first_name ?? ""} ${s.last_name ?? ""}`.trim() : "a student");

export default function Guardians() {
    const currentRole = useCurrentRole();
    // Teachers and bursars can view guardians but not edit or message them
    const canManage = canManageSchoolSetup(currentRole);
    const { selectedTenant } = useTenant();
    const schoolId = selectedTenant?.id;
    const { toast } = useToast();
    const { data: students, isLoading: studentsLoading } = useStudents(schoolId);
    const { data: guardians = [], isLoading: guardiansLoading, error: guardiansError } = useGuardians(schoolId);
    const updateGuardianMutation = useUpdateGuardian();
    const deleteGuardianMutation = useDeleteGuardian();
    const setPrimaryMutation = useSetPrimaryGuardian();

    const [activeTab, setActiveTab] = useUrlTab(["guardians", "messages"], "guardians");

    // Edit dialog
    const [editingGuardian, setEditingGuardian] = useState<Guardian | null>(null);
    const [editForm, setEditForm] = useState<GuardianDetails | null>(null);
    const [editError, setEditError] = useState<string | null>(null);

    // Delete confirmation and message history
    const [deleting, setDeleting] = useState<Guardian | null>(null);
    const [historyFor, setHistoryFor] = useState<Guardian | null>(null);

    const [setPrimaryLoading, setSetPrimaryLoading] = useState<Set<string>>(new Set());
    const [search, setSearch] = useState("");
    const [sortDesc, setSortDesc] = useState(false);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);

    // Open a student on the Students page's Student Details tab (it loads them)
    const { setStudentDetails } = useStructure();
    const [, navigate] = useLocation();
    const openStudent = (studentNo?: string) => {
        if (!studentNo) return;
        setStudentDetails({ identity: studentNo, details: null, loading: false });
        navigate("/students?tab=view-student");
    };

    const studentOptions: { value: string; label: string }[] = ((students || []) as any[]).map((s: any) => ({
        value: s.id as string,
        label: `${s.first_name} ${s.last_name} (${[s.student_no, s.reg_no].filter(Boolean).join(" · ")})`,
    }));

    /** Each student's guardians, from the guardian list: who a message to that student goes to */
    const guardiansByStudent = useMemo(() => {
        const map = new Map<string, { guardian: Guardian; isPrimary: boolean }[]>();
        for (const g of guardians as Guardian[]) {
            for (const sg of g.students ?? []) {
                if (!sg.student?.id) continue;
                map.set(sg.student.id, [...(map.get(sg.student.id) ?? []), { guardian: g, isPrimary: !!sg.is_primary }]);
            }
        }
        return map;
    }, [guardians]);

    const handleEditGuardian = (guardian: Guardian) => {
        setEditingGuardian(guardian);
        setEditForm({
            firstName: guardian.first_name || "",
            lastName: guardian.last_name || "",
            email: guardian.email || "",
            phone: guardian.phone || "",
        });
        setEditError(null);
    };

    const handleEditSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingGuardian || !editForm) return;
        setEditError(null);
        try {
            await updateGuardianMutation.mutateAsync({ guardianId: editingGuardian.id, data: editForm });
            toast({ title: `Saved ${editForm.firstName} ${editForm.lastName}`.trim() });
            setEditingGuardian(null);
        } catch (e) {
            setEditError((e as Error).message || "Couldn't save the guardian.");
        }
    };

    const confirmDelete = async () => {
        if (!deleting) return;
        const name = guardianName(deleting);
        try {
            await deleteGuardianMutation.mutateAsync({ guardianId: deleting.id });
            toast({ title: `Deleted ${name}` });
        } catch (e) {
            toast({ variant: "destructive", title: "Couldn't delete the guardian", description: (e as Error).message });
        } finally {
            setDeleting(null);
        }
    };

    const handleSetPrimary = async (studentId: string, guardianId: string) => {
        const key = `${studentId}-${guardianId}`;
        setSetPrimaryLoading((prev) => new Set(prev).add(key));
        try {
            await setPrimaryMutation.mutateAsync({ studentId, guardianId });
        } catch (e) {
            toast({ variant: "destructive", title: "Couldn't set the primary guardian", description: (e as Error).message });
        } finally {
            setSetPrimaryLoading((prev) => {
                const next = new Set(prev);
                next.delete(key);
                return next;
            });
        }
    };

    const filteredGuardians = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return guardians;
        return guardians.filter((g: any) => {
            const studentNames = (g.students || []).map((sg: any) => `${sg.student?.first_name || ""} ${sg.student?.last_name || ""}`).join(" ");
            return [g.first_name, g.last_name, g.email, g.phone, studentNames]
                .filter(Boolean)
                .some((v) => v!.toLowerCase().includes(q));
        });
    }, [guardians, search]);

    // Sorted by name (last name, then first), then one page of it
    const sortedGuardians = useMemo(() => {
        const key = (g: Guardian) => `${g.last_name ?? ""} ${g.first_name ?? ""}`.trim().toLowerCase();
        const out = [...(filteredGuardians as Guardian[])].sort((a, b) => key(a).localeCompare(key(b)));
        return sortDesc ? out.reverse() : out;
    }, [filteredGuardians, sortDesc]);
    const total = sortedGuardians.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const currentPage = Math.min(page, totalPages);
    const start = (currentPage - 1) * perPage;
    const pageGuardians = sortedGuardians.slice(start, start + perPage);

    // ---- Send a message ----
    const {
        control,
        watch,
        handleSubmit: handleMessageSubmit,
        reset: resetMessageForm,
        formState: { errors: messageErrors, isSubmitting: messageIsSubmitting },
    } = useForm<MessageFormData>({
        defaultValues: { studentId: "", type: "Email", category: "", subject: "", message: "" },
    });
    const [messageError, setMessageError] = useState<string | null>(null);
    const [messageTo, setMessageTo] = useState<"student" | "class">("student");

    // Who the message will go to: the selected student's primary guardian
    const messageStudentId = watch("studentId");
    const studentGuardians = messageStudentId ? (guardiansByStudent.get(messageStudentId) ?? []) : [];
    const recipient = studentGuardians.find((x) => x.isPrimary)?.guardian ?? null;
    const recipientProblem = !messageStudentId
        ? null
        : !studentGuardians.length
          ? "This student has no guardians yet. Add one from the student's details (Students → Student Details)."
          : !recipient
            ? `None of this student's guardians is set as primary. Click "Set Primary" next to one of them in the Guardians List: ${studentGuardians.map((x) => guardianName(x.guardian)).join(", ")}.`
            : !recipient.email
              ? `${guardianName(recipient)}, the primary guardian, has no email address. Add one with the edit button in the Guardians List.`
              : null;

    const onSendMessage = async (data: MessageFormData) => {
        setMessageError(null);
        try {
            const res = await guardiansApi.sendMessageToStudentGuardians(data.studentId, {
                type: data.type,
                category: data.category || undefined,
                subject: data.subject,
                message: data.message,
            });
            if (!res.ok) {
                setMessageError(await errorMessage(res, "Couldn't send the message. Please try again."));
                return; // keep what they typed
            }
            toast({ title: "Message sent", description: recipient ? `Sent to ${guardianName(recipient)} (${recipient.email}).` : undefined });
            resetMessageForm();
        } catch (err) {
            setMessageError((err as Error)?.message || "Couldn't send the message. Check your connection and try again.");
        }
    };

    return (
        <AppLayout title="Guardians" description="Manage guardians for students." breadcrumbs={[{ label: "Guardians" }]}>
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className={`grid w-full border-b ${canManage ? "grid-cols-2" : "grid-cols-1"}`}>
                    <TabsTrigger value="guardians">Guardians List</TabsTrigger>
                    {canManage && <TabsTrigger value="messages">Guardian Messages</TabsTrigger>}
                </TabsList>

                <TabsContent value="guardians">
                    <Card className="border-slate-200">
                        <CardHeader className="flex flex-col sm:flex-row sm:items-center gap-4">
                            <div className="sm:mr-auto">
                                <CardDescription>Total: {guardians.length} guardians</CardDescription>
                                <CardDescription className="mt-1">To add a guardian, open the student under Students → Student Details.</CardDescription>
                            </div>
                            <Input
                                placeholder="Search by name, email, phone or student"
                                value={search}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setSearch(e.target.value); setPage(1); }}
                                className="max-w-sm"
                            />
                            <ShadSelect value={String(perPage)} onValueChange={(v: string) => { setPerPage(Number(v)); setPage(1); }}>
                                <SelectTrigger className="w-28" aria-label="Guardians per page">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {[10, 25, 50, 100].map((n) => <SelectItem key={n} value={String(n)}>{n} / page</SelectItem>)}
                                </SelectContent>
                            </ShadSelect>
                        </CardHeader>
                        <CardContent>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left table-auto border-collapse">
                                    <thead>
                                        <tr className="bg-gray-100">
                                            <th className="px-3 py-2 text-sm font-medium" aria-sort={sortDesc ? "descending" : "ascending"}>
                                                <button type="button" className="inline-flex items-center gap-1 hover:text-slate-900" onClick={() => setSortDesc((d) => !d)} title="Sort by name">
                                                    Name {sortDesc ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />}
                                                </button>
                                            </th>
                                            <th className="px-3 py-2 text-sm font-medium">Email</th>
                                            <th className="px-3 py-2 text-sm font-medium">Phone</th>
                                            <th className="px-3 py-2 text-sm font-medium">Students</th>
                                            <th className="px-3 py-2 text-sm font-medium text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody aria-busy={guardiansLoading}>
                                        {guardiansLoading && filteredGuardians.length === 0 ? (
                                            [...Array(6)].map((_, i) => (
                                                <tr key={i} className="border-t">
                                                    <td className="px-3 py-3"><Skeleton className="h-4 w-24" /></td>
                                                    <td className="px-3 py-3"><Skeleton className="h-4 w-32" /></td>
                                                    <td className="px-3 py-3"><Skeleton className="h-4 w-20" /></td>
                                                    <td className="px-3 py-3"><Skeleton className="h-4 w-40" /></td>
                                                    <td className="px-3 py-3"><Skeleton className="h-4 w-16 ml-auto" /></td>
                                                </tr>
                                            ))
                                        ) : guardiansError ? (
                                            <tr>
                                                <td colSpan={5} className="text-red-500 text-xs py-4">{guardiansError?.message}</td>
                                            </tr>
                                        ) : filteredGuardians.length === 0 ? (
                                            <tr>
                                                <td colSpan={5}>
                                                    <NoDataComponent
                                                        message={
                                                            search.trim()
                                                                ? `No guardian matches "${search.trim()}". Try a different name, email, phone or student.`
                                                                : "No guardians yet. Add them from each student's details (Students → Student Details)."
                                                        }
                                                    />
                                                </td>
                                            </tr>
                                        ) : (
                                            pageGuardians.map((g: Guardian) => (
                                                <tr key={g.id} className="border-t">
                                                    <td className="px-3 py-2">{g.first_name} {g.last_name}</td>
                                                    <td className="px-3 py-2">{g.email}</td>
                                                    <td className="px-3 py-2">{g.phone}</td>
                                                    <td className="px-3 py-2">
                                                        <ul>
                                                            {g.students.map((sg) => (
                                                                <li key={sg.id} className="flex flex-wrap items-center gap-2 py-0.5">
                                                                    {sg.student?.student_no ? (
                                                                        <button type="button" className="text-left text-primary hover:underline" onClick={() => openStudent(sg.student?.student_no)} title="Open student details">
                                                                            {studentName(sg.student)}
                                                                        </button>
                                                                    ) : (
                                                                        studentName(sg.student)
                                                                    )}
                                                                    {sg.relation && <> (<span className="italic px-0">{sg.relation}</span>)</>}
                                                                    {sg.is_primary && (
                                                                        <span className="rounded-md bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">Primary</span>
                                                                    )}
                                                                    {canManage && !sg.is_primary && sg.student?.id && (
                                                                        <Button
                                                                            variant="outline"
                                                                            size="sm"
                                                                            className="h-6 px-2 text-xs"
                                                                            onClick={() => handleSetPrimary(sg.student!.id, g.id)}
                                                                            disabled={setPrimaryLoading.has(`${sg.student.id}-${g.id}`)}
                                                                            title={`Make ${guardianName(g)} the primary guardian of ${studentName(sg.student)}`}
                                                                        >
                                                                            {setPrimaryLoading.has(`${sg.student.id}-${g.id}`) ? "Setting…" : "Set Primary"}
                                                                        </Button>
                                                                    )}
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    </td>
                                                    <td className="px-3 py-2 text-right whitespace-nowrap">
                                                        {canManage && (
                                                            <>
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    className="h-8 w-8 text-slate-600 hover:text-slate-900"
                                                                    onClick={() => setHistoryFor(g)}
                                                                    title="Messages sent"
                                                                    aria-label={`Messages sent to ${guardianName(g)}`}
                                                                >
                                                                    <Mail className="h-4 w-4" />
                                                                </Button>
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    className="h-8 w-8 text-blue-600 hover:text-blue-800"
                                                                    onClick={() => handleEditGuardian(g)}
                                                                    title="Edit"
                                                                    aria-label={`Edit ${guardianName(g)}`}
                                                                >
                                                                    <Edit className="h-4 w-4" />
                                                                </Button>
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    className="h-8 w-8 text-red-600 hover:text-red-800"
                                                                    onClick={() => setDeleting(g)}
                                                                    title="Delete"
                                                                    aria-label={`Delete ${guardianName(g)}`}
                                                                >
                                                                    <Trash2 className="h-4 w-4" />
                                                                </Button>
                                                            </>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            {total > 0 && (
                                <div className="mt-4 flex items-center justify-between">
                                    <div className="text-sm text-slate-500">Showing {start + 1}–{Math.min(start + perPage, total)} of {total} guardians</div>
                                    <div className="flex items-center gap-2">
                                        <Button variant="outline" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Prev</Button>
                                        <div className="px-2">{currentPage} / {totalPages}</div>
                                        <Button variant="outline" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>Next</Button>
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="messages">
                    <Card className="border-slate-200">
                        <CardHeader className="space-y-3">
                            <div className="inline-flex w-fit rounded-md border p-1" role="tablist" aria-label="Who to message">
                                {([["student", "One student"], ["class", "A whole class"]] as const).map(([v, label]) => (
                                    <button
                                        key={v}
                                        type="button"
                                        role="tab"
                                        aria-selected={messageTo === v}
                                        onClick={() => setMessageTo(v)}
                                        className={`rounded px-3 py-1.5 text-sm font-medium transition ${messageTo === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                            <CardDescription>
                                {messageTo === "student"
                                    ? "Select a student and send a message to their primary guardian."
                                    : "Email the guardians of everyone in a class or stream. You'll see who it reaches before sending."}
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {messageTo === "class" && schoolId ? (
                                <ClassMessageForm schoolId={schoolId} categories={MESSAGE_CATEGORIES} />
                            ) : (
                            <form onSubmit={handleMessageSubmit(onSendMessage)} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Left column */}
                                <div className="flex flex-col gap-4">
                                    <div>
                                        <Label>Student *</Label>
                                        <Controller
                                            name="studentId"
                                            control={control}
                                            rules={{ required: "Student is required" }}
                                            render={({ field }) => (
                                                <Select
                                                    inputId="sendMessageStudent"
                                                    options={studentOptions}
                                                    value={studentOptions.find((opt) => opt.value === field.value) || null}
                                                    onChange={(opt: { value: string } | null) => field.onChange(opt?.value || "")}
                                                    placeholder="Select student..."
                                                    isDisabled={studentsLoading}
                                                />
                                            )}
                                        />
                                        {messageErrors.studentId && <div className="text-red-500 text-xs">{messageErrors.studentId.message}</div>}
                                        {recipient && !recipientProblem && (
                                            <p className="mt-2 text-sm text-slate-600">
                                                Goes to <span className="font-medium text-slate-900">{guardianName(recipient)}</span> ({recipient.email}), the primary guardian.
                                            </p>
                                        )}
                                        {recipientProblem && (
                                            <Alert variant="destructive" className="mt-2">
                                                <AlertCircle className="h-4 w-4" />
                                                <AlertDescription>{recipientProblem}</AlertDescription>
                                            </Alert>
                                        )}
                                    </div>
                                    <div>
                                        <Label>Category</Label>
                                        <Controller
                                            name="category"
                                            control={control}
                                            render={({ field }) => (
                                                <ShadSelect value={field.value || "none"} onValueChange={(v) => field.onChange(v === "none" ? "" : v)}>
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="none">No category</SelectItem>
                                                        {MESSAGE_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                                                    </SelectContent>
                                                </ShadSelect>
                                            )}
                                        />
                                        <p className="mt-1 text-xs text-muted-foreground">Sent by email. SMS and WhatsApp are coming.</p>
                                    </div>
                                </div>
                                {/* Right column */}
                                <div className="flex flex-col gap-4">
                                    <div>
                                        <Label>Subject *</Label>
                                        <Controller
                                            name="subject"
                                            control={control}
                                            rules={{ required: "Subject is required" }}
                                            render={({ field }) => <Input {...field} />}
                                        />
                                        {messageErrors.subject && <div className="text-red-500 text-xs">{messageErrors.subject.message}</div>}
                                    </div>
                                    <div className="flex-1 flex flex-col">
                                        <Label>Message *</Label>
                                        <Controller
                                            name="message"
                                            control={control}
                                            rules={{ required: "Message is required" }}
                                            render={({ field }) => <textarea {...field} className="w-full border rounded p-2 min-h-[120px] flex-1" rows={6} />}
                                        />
                                        {messageErrors.message && <div className="text-red-500 text-xs">{messageErrors.message.message}</div>}
                                    </div>
                                </div>
                                <div className="md:col-span-2 flex flex-col gap-2">
                                    {messageError && <div className="text-red-500 text-xs">{messageError}</div>}
                                    <SubmitButton
                                        loading={messageIsSubmitting}
                                        disabled={messageIsSubmitting || !!recipientProblem}
                                        text="Send Message"
                                        className="w-full"
                                    />
                                </div>
                            </form>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            {/* Edit */}
            <Dialog open={!!editingGuardian} onOpenChange={(open) => !open && setEditingGuardian(null)}>
                <DialogContent className="top-10 md:top-10 !translate-y-0">
                    <DialogTitle>Edit Guardian</DialogTitle>
                    <form onSubmit={handleEditSubmit} className="space-y-4 mt-4">
                        {([
                            ["editFirstName", "firstName", "First Name", "text"],
                            ["editLastName", "lastName", "Last Name", "text"],
                            ["editEmail", "email", "Email", "email"],
                            ["editPhone", "phone", "Phone", "text"],
                        ] as const).map(([id, name, label, type]) => (
                            <div key={id}>
                                <Label htmlFor={id}>{label} *</Label>
                                <Input
                                    id={id}
                                    name={name}
                                    type={type}
                                    value={editForm?.[name] || ""}
                                    onChange={(e) => editForm && setEditForm({ ...editForm, [name]: e.target.value })}
                                    required
                                />
                            </div>
                        ))}
                        <div>
                            <div className="text-sm text-gray-600">Only guardian details can be edited here. Links to students are changed from each student's details.</div>
                            {editError && <div className="text-red-500 text-xs">{editError}</div>}
                        </div>
                        <SubmitButton loading={updateGuardianMutation.isPending} disabled={updateGuardianMutation.isPending} text="Save Changes" className="w-full" />
                    </form>
                </DialogContent>
            </Dialog>

            {/* Delete */}
            <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete {deleting ? guardianName(deleting) : "this guardian"}?</AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-2 text-sm text-muted-foreground">
                                <p>This can't be undone. It also removes:</p>
                                <ul className="list-disc pl-5">
                                    <li>
                                        their link to{" "}
                                        {deleting?.students.length
                                            ? deleting.students.map((sg) => studentName(sg.student)).join(", ")
                                            : "no students"}
                                        {deleting?.students.some((sg) => sg.is_primary) ? " (as primary guardian, so those students will have no primary guardian until you set one)" : ""}
                                    </li>
                                    <li>the history of messages sent to them</li>
                                </ul>
                                <p>To unlink them from just one student, use that student's details instead.</p>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleteGuardianMutation.isPending}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-red-600 hover:bg-red-700"
                            disabled={deleteGuardianMutation.isPending}
                            onClick={(e) => {
                                e.preventDefault();
                                void confirmDelete();
                            }}
                        >
                            {deleteGuardianMutation.isPending ? "Deleting…" : "Delete guardian"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Message history */}
            <Dialog open={!!historyFor} onOpenChange={(open) => !open && setHistoryFor(null)}>
                <DialogContent className="max-w-2xl">
                    <DialogTitle>Messages sent to {historyFor ? guardianName(historyFor) : ""}</DialogTitle>
                    <DialogDescription>{historyFor?.email ?? "No email address"}</DialogDescription>
                    {historyFor && <MessageHistory guardianId={historyFor.id} />}
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}

const MESSAGE_CATEGORIES = ["General", "Academic", "Fees", "Attendance", "Discipline", "Health", "Event"];

const STATUS_STYLE: Record<string, string> = {
    sent: "bg-green-100 text-green-700 border-green-300",
    failed: "bg-red-100 text-red-700 border-red-300",
    pending: "bg-amber-100 text-amber-700 border-amber-300",
};

/** Messages sent to one guardian, newest first */
function MessageHistory({ guardianId }: { guardianId: string }) {
    const { data, isLoading, error } = useQuery({
        queryKey: ["guardian-messages", guardianId],
        queryFn: async (): Promise<SentMessage[]> => {
            const res = await guardiansApi.messages(guardianId);
            if (!res.ok) throw new Error(await errorMessage(res, "Couldn't load the messages."));
            return res.json();
        },
    });
    if (isLoading) {
        return (
            <div className="space-y-3" aria-busy="true" aria-label="Loading messages">
                {[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-md bg-muted" />)}
            </div>
        );
    }
    if (error) return <p className="text-sm text-red-600">{(error as Error).message}</p>;
    if (!data?.length) return <NoDataComponent message="No messages have been sent to this guardian yet." />;
    return (
        <ul className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
            {data.map((m) => (
                <li key={m.id} className="rounded-md border p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium">{m.subject || "(no subject)"}</p>
                        <span className={`rounded border px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLE[m.status] ?? "bg-slate-100 text-slate-700 border-slate-300"}`}>
                            {m.status}
                        </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        {m.type}
                        {m.category ? ` · ${m.category}` : ""} · {new Date(m.sent_at ?? m.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-slate-700">{m.message}</p>
                </li>
            ))}
        </ul>
    );
}
