import { useUrlTab } from "@/hooks/use-url-tab";
import { RefreshButton } from "@/components/common/RefreshButton";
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
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectTrigger,
    SelectValue,
    Select as ShadSelect,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTenant } from "@/context/TenantContext";
import {
    useDeleteGuardian,
    useGuardianDirectory,
    useSetPrimaryGuardian,
    useUpdateGuardian,
    type DirectoryGuardian,
} from "@/hooks/use-guardians";
import { useStudents } from "@/hooks/use-students";
import { guardiansApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { CONTACT_FILTER_LABEL, firstFew, SMS_STATUS, type ContactFilter } from "@/lib/guardians";
import { groupForPicking } from "@/lib/streams";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowDown, ArrowUp, Edit, Mail, Phone, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useStructure, useStructureLoading } from "@/context/StructureContext";
import { useLocation } from "wouter";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import Select from "react-select";
import { ClassMessageForm } from "./GuardianClassMessage";
import { AddGuardianDialog, GuardianCoverageCard, InlineNotice, type Notice } from "./GuardianTools";

type Guardian = DirectoryGuardian;
type StudentLink = Guardian["students"][number];

interface GuardianDetails {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    smsOptOut: boolean;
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
const studentName = (s?: StudentLink["student"]) => (s ? `${s.first_name ?? ""} ${s.last_name ?? ""}`.trim() : "a student");
const ALL_CLASSES = "all";

const TONE: Record<string, string> = {
    ok: "bg-emerald-50 text-emerald-700 border-emerald-200",
    warn: "bg-amber-50 text-amber-800 border-amber-200",
    muted: "bg-slate-100 text-slate-600 border-slate-200",
};

export default function Guardians() {
    const currentRole = useCurrentRole();
    // Teachers and bursars can view guardians but not edit or message them
    const canManage = canManageSchoolSetup(currentRole);
    const { selectedTenant } = useTenant();
    const schoolId = selectedTenant?.id;
    const [notice, setNotice] = useState<Notice | null>(null);
    // Success notes fade on their own; errors stay until dismissed
    useEffect(() => {
        if (notice?.tone !== "success") return;
        const t = setTimeout(() => setNotice(null), 6000);
        return () => clearTimeout(t);
    }, [notice]);
    const { data: students, isLoading: studentsLoading } = useStudents(schoolId);
    const updateGuardianMutation = useUpdateGuardian();
    const deleteGuardianMutation = useDeleteGuardian();
    const setPrimaryMutation = useSetPrimaryGuardian();

    const [activeTab, setActiveTab] = useUrlTab(["guardians", "messages"], "guardians");

    // Edit, add, delete and message history
    const [editingGuardian, setEditingGuardian] = useState<Guardian | null>(null);
    const [editForm, setEditForm] = useState<GuardianDetails | null>(null);
    const [editError, setEditError] = useState<string | null>(null);
    const [adding, setAdding] = useState<{ studentId?: string } | null>(null);
    const [deleting, setDeleting] = useState<Guardian | null>(null);
    const [historyFor, setHistoryFor] = useState<Guardian | null>(null);
    const [setPrimaryLoading, setSetPrimaryLoading] = useState<string | null>(null);

    // List filters: searched, filtered, sorted and paged on the server
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    useEffect(() => {
        const t = setTimeout(() => setSearch(searchInput.trim()), 300);
        return () => clearTimeout(t);
    }, [searchInput]);
    const [classId, setClassId] = useState(ALL_CLASSES);
    const [contact, setContact] = useState<ContactFilter>("all");
    const [sortDesc, setSortDesc] = useState(false);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(25);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    useEffect(() => setPage(1), [search, classId, contact, perPage]);

    const queryClient = useQueryClient();
    const directory = useGuardianDirectory(schoolId, {
        page,
        pageSize: perPage,
        search: search || undefined,
        classId: classId === ALL_CLASSES ? undefined : classId,
        contact,
        sort: sortDesc ? "desc" : "asc",
    });
    const pageGuardians = directory.data?.items ?? [];
    const total = directory.data?.total ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const start = (page - 1) * perPage;
    const filtered = !!search || classId !== ALL_CLASSES || contact !== "all";

    // Classes (and streams) to filter by
    const { structure, structureSchoolId, fetchStructure, setStudentDetails } = useStructure();
    useEffect(() => {
        if (schoolId && structureSchoolId !== schoolId) void fetchStructure(schoolId);
    }, [schoolId, structureSchoolId, fetchStructure]);
    const structureLoading = useStructureLoading(schoolId);
    const classGroups = useMemo(
        () => groupForPicking(((structure?.definitionsOptions ?? []) as any[]).filter((c) => !c.is_archived)),
        [structure],
    );
    const classLabel = useMemo(() => {
        if (classId === ALL_CLASSES) return undefined;
        for (const g of classGroups) {
            if (g.key === classId) return g.isStreams ? `${g.label} (all streams)` : g.label;
            const item = g.items.find((c: any) => c.id === classId);
            if (item) return (item as any).name as string;
        }
        return undefined;
    }, [classGroups, classId]);

    // Open a student on the Students page's Student Details tab (it loads them)
    const [, navigate] = useLocation();
    const openStudent = (studentNo?: string | null) => {
        if (!studentNo) return;
        setStudentDetails({ identity: studentNo, details: null, loading: false });
        navigate("/students?tab=view-student");
    };

    const studentOptions: { value: string; label: string }[] = ((students || []) as any[]).map((s: any) => ({
        value: s.id as string,
        label: `${s.first_name} ${s.last_name} (${[s.student_no, s.reg_no].filter(Boolean).join(" · ")})`,
    }));

    const handleEditGuardian = (guardian: Guardian) => {
        setEditingGuardian(guardian);
        setEditForm({
            firstName: guardian.first_name || "",
            lastName: guardian.last_name || "",
            email: guardian.email || "",
            phone: guardian.phone || "",
            smsOptOut: !!guardian.sms_opt_out,
        });
        setEditError(null);
    };
    // Keep the open edit dialog's student links current after "Make primary"
    useEffect(() => {
        if (!editingGuardian) return;
        const fresh = pageGuardians.find((g) => g.id === editingGuardian.id);
        if (fresh && fresh !== editingGuardian) setEditingGuardian(fresh);
    }, [pageGuardians, editingGuardian]);

    const handleEditSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingGuardian || !editForm) return;
        setEditError(null);
        try {
            await updateGuardianMutation.mutateAsync({ guardianId: editingGuardian.id, data: editForm });
            setNotice({ tone: "success", text: `Saved ${`${editForm.firstName} ${editForm.lastName}`.trim()}.` });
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
            setNotice({ tone: "success", text: `Deleted ${name}.` });
        } catch (e) {
            setNotice({ tone: "error", text: (e as Error).message || "Couldn't delete the guardian." });
        } finally {
            setDeleting(null);
        }
    };

    const handleSetPrimary = async (studentId: string, guardianId: string) => {
        setSetPrimaryLoading(`${studentId}-${guardianId}`);
        try {
            await setPrimaryMutation.mutateAsync({ studentId, guardianId });
        } catch (e) {
            setNotice({ tone: "error", text: (e as Error).message || "Couldn't set the primary guardian." });
        } finally {
            setSetPrimaryLoading(null);
        }
    };

    const clearFilters = () => {
        setSearchInput("");
        setSearch("");
        setClassId(ALL_CLASSES);
        setContact("all");
    };

    const toggleExpanded = (id: string) =>
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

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

    // Who the message will go to: the selected student's primary guardian (fetched for that student only)
    const messageStudentId = watch("studentId");
    const studentGuardiansQuery = useGuardianDirectory(
        schoolId,
        { page: 1, pageSize: 100, studentId: messageStudentId || undefined },
        activeTab === "messages" && !!messageStudentId,
    );
    const studentGuardians = useMemo(
        () =>
            messageStudentId
                ? (studentGuardiansQuery.data?.items ?? []).map((g) => ({
                      guardian: g,
                      isPrimary: !!g.students.find((sg) => sg.student?.id === messageStudentId)?.is_primary,
                  }))
                : [],
        [messageStudentId, studentGuardiansQuery.data],
    );
    const recipientLoading = !!messageStudentId && (studentGuardiansQuery.isLoading || studentGuardiansQuery.isPlaceholderData);
    const recipient = studentGuardians.find((x) => x.isPrimary)?.guardian ?? null;
    const recipientProblem =
        !messageStudentId || recipientLoading
            ? null
            : !studentGuardians.length
              ? "This student has no guardians yet. Add one with \"Add guardian\" in the Guardians List."
              : !recipient
                ? `None of this student's guardians is set as primary. Use Edit on one of them in the Guardians List: ${studentGuardians.map((x) => guardianName(x.guardian)).join(", ")}.`
                : !recipient.email
                  ? `${guardianName(recipient)}, the primary guardian, has no email address. Add one with Edit in the Guardians List.`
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
            setNotice({ tone: "success", text: recipient ? `Message sent to ${guardianName(recipient)} (${recipient.email}).` : "Message sent." });
            resetMessageForm();
        } catch (err) {
            setMessageError((err as Error)?.message || "Couldn't send the message. Check your connection and try again.");
        }
    };

    return (
        <AppLayout title="Guardians" description="Manage guardians for students." breadcrumbs={[{ label: "Guardians" }]}>
            {notice && (
                <div className="mb-4">
                    <InlineNotice notice={notice} onDismiss={() => setNotice(null)} />
                </div>
            )}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className={`grid w-full border-b ${canManage ? "grid-cols-2" : "grid-cols-1"}`}>
                    <TabsTrigger value="guardians">Guardians List</TabsTrigger>
                    {canManage && <TabsTrigger value="messages">Guardian Messages</TabsTrigger>}
                </TabsList>
                <TabsContent value="guardians" className="space-y-4">
                    {schoolId && (
                        <GuardianCoverageCard
                            schoolId={schoolId}
                            classId={classId === ALL_CLASSES ? undefined : classId}
                            classLabel={classLabel}
                            canManage={canManage}
                            onAddGuardian={(studentId) => setAdding({ studentId })}
                            onOpenStudent={openStudent}
                            onFindStudent={(name) => {
                                setContact("all");
                                setSearchInput(name);
                            }}
                        />
                    )}
                    <Card className="border-slate-200">
                        <CardHeader className="space-y-3">
                            <div className="flex flex-wrap items-center gap-3">
                                <CardDescription className="mr-auto">
                                    {directory.isLoading ? "Loading guardians…" : `${total} guardian${total === 1 ? "" : "s"}${filtered ? " match" : ""}`}
                                </CardDescription>
                                <RefreshButton
                                    onRefresh={() => queryClient.invalidateQueries({ queryKey: ["guardians"] })}
                                    refreshing={directory.isRefetching}
                                />
                                {canManage && (
                                    <Button size="sm" className="gap-1" onClick={() => setAdding({})}>
                                        <Plus className="h-4 w-4" /> Add guardian
                                    </Button>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                                <Input
                                    placeholder="Search name, email, phone, student or student no."
                                    value={searchInput}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchInput(e.target.value)}
                                    className="min-w-[14rem] flex-1 sm:max-w-sm"
                                    aria-label="Search guardians"
                                />
                                <ShadSelect value={classId} onValueChange={setClassId}>
                                    <SelectTrigger loading={structureLoading} className="w-48" aria-label="Filter by class">
                                        <SelectValue placeholder="All classes" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value={ALL_CLASSES}>All classes</SelectItem>
                                        {classGroups.map((g) =>
                                            g.isStreams ? (
                                                <SelectGroup key={g.key}>
                                                    <SelectLabel>{g.label}</SelectLabel>
                                                    <SelectItem value={g.key}>{g.label} (all streams)</SelectItem>
                                                    {g.items.map((c: any) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                                                </SelectGroup>
                                            ) : (
                                                <SelectItem key={g.key} value={g.key}>{g.label}</SelectItem>
                                            ),
                                        )}
                                    </SelectContent>
                                </ShadSelect>
                                <ShadSelect value={contact} onValueChange={(v) => setContact(v as ContactFilter)}>
                                    <SelectTrigger className="w-40" aria-label="Filter by contact details">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {(Object.keys(CONTACT_FILTER_LABEL) as ContactFilter[]).map((k) => (
                                            <SelectItem key={k} value={k}>{CONTACT_FILTER_LABEL[k]}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </ShadSelect>
                                {filtered && (
                                    <Button variant="ghost" size="sm" className="gap-1 text-slate-600" onClick={clearFilters}>
                                        <X className="h-4 w-4" /> Clear
                                    </Button>
                                )}
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="overflow-x-auto">
                                <table className={`w-full text-left table-auto border-collapse transition-opacity ${directory.isPlaceholderData ? "opacity-60" : ""}`}>
                                    <thead>
                                        <tr className="bg-gray-100">
                                            <th className="px-3 py-2 text-sm font-medium" aria-sort={sortDesc ? "descending" : "ascending"}>
                                                <button type="button" className="inline-flex items-center gap-1 hover:text-slate-900" onClick={() => setSortDesc((d) => !d)}>
                                                    Name {sortDesc ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />}
                                                </button>
                                            </th>
                                            <th className="px-3 py-2 text-sm font-medium">Contact</th>
                                            <th className="px-3 py-2 text-sm font-medium">Students</th>
                                            <th className="px-3 py-2 text-sm font-medium text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody aria-busy={directory.isFetching}>
                                        {directory.isLoading ? (
                                            [...Array(6)].map((_, i) => (
                                                <tr key={i} className="border-t">
                                                    <td className="px-3 py-3"><Skeleton className="h-4 w-28" /></td>
                                                    <td className="px-3 py-3"><Skeleton className="h-8 w-40" /></td>
                                                    <td className="px-3 py-3"><Skeleton className="h-4 w-40" /></td>
                                                    <td className="px-3 py-3"><Skeleton className="h-4 w-16 ml-auto" /></td>
                                                </tr>
                                            ))
                                        ) : directory.error ? (
                                            <tr>
                                                <td colSpan={4} className="text-red-500 text-sm py-4">{(directory.error as Error).message}</td>
                                            </tr>
                                        ) : pageGuardians.length === 0 ? (
                                            <tr>
                                                <td colSpan={4}>
                                                    <NoDataComponent
                                                        message={
                                                            filtered
                                                                ? "No guardian matches these filters. Try a different search, class or contact filter."
                                                                : canManage
                                                                  ? "No guardians yet. Use \"Add guardian\" to add the first one."
                                                                  : "No guardians yet."
                                                        }
                                                    />
                                                </td>
                                            </tr>
                                        ) : (
                                            pageGuardians.map((g) => {
                                                const sms = SMS_STATUS[g.sms_status] ?? SMS_STATUS.invalid;
                                                const isOpen = expanded.has(g.id);
                                                const { shown, more } = firstFew(g.students, 2, isOpen);
                                                return (
                                                    <tr key={g.id} className="border-t align-top">
                                                        <td className="px-3 py-2 font-medium text-slate-900">{guardianName(g)}</td>
                                                        <td className="px-3 py-2 text-sm">
                                                            {g.email ? (
                                                                <div className="flex items-center gap-1.5 text-slate-700">
                                                                    <Mail className="h-3.5 w-3.5 text-slate-400" /> {g.email}
                                                                </div>
                                                            ) : (
                                                                <div className="flex items-center gap-1.5 text-amber-700">
                                                                    <Mail className="h-3.5 w-3.5" /> No email
                                                                </div>
                                                            )}
                                                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-slate-700">
                                                                <Phone className="h-3.5 w-3.5 text-slate-400" />
                                                                {g.phone || <span className="text-slate-400">No phone</span>}
                                                                <span className={`rounded border px-1.5 py-px text-[11px] font-medium ${TONE[sms.tone]}`} title={sms.hint}>
                                                                    {sms.label}
                                                                </span>
                                                            </div>
                                                        </td>
                                                        <td className="px-3 py-2 text-sm">
                                                            <ul>
                                                                {shown.map((sg) => (
                                                                    <li key={sg.id} className="flex flex-wrap items-center gap-x-1.5 py-0.5">
                                                                        {sg.student?.student_no ? (
                                                                            <button type="button" className="text-left text-primary hover:underline" onClick={() => openStudent(sg.student?.student_no)}>
                                                                                {studentName(sg.student)}
                                                                            </button>
                                                                        ) : (
                                                                            studentName(sg.student)
                                                                        )}
                                                                        {sg.student?.class_name && <span className="text-xs text-slate-500">· {sg.student.class_name}</span>}
                                                                        {sg.relation && <span className="text-xs italic text-slate-500">({sg.relation})</span>}
                                                                        {sg.is_primary && (
                                                                            <span className="rounded-md bg-green-100 px-1.5 py-px text-[11px] font-medium text-green-700">Primary</span>
                                                                        )}
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                            {g.students.length > 2 && (
                                                                <button type="button" className="text-xs text-primary hover:underline" onClick={() => toggleExpanded(g.id)}>
                                                                    {isOpen ? "Show less" : `+${more} more`}
                                                                </button>
                                                            )}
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
                                                                        title="Edit, or make primary"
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
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            {total > 0 && (
                                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                                    <div className="text-sm text-slate-500">Showing {start + 1}–{Math.min(start + perPage, total)} of {total}</div>
                                    <div className="flex items-center gap-2">
                                        <ShadSelect value={String(perPage)} onValueChange={(v: string) => setPerPage(Number(v))}>
                                            <SelectTrigger className="w-28" aria-label="Guardians per page">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {[25, 50, 100].map((n) => <SelectItem key={n} value={String(n)}>{n} / page</SelectItem>)}
                                            </SelectContent>
                                        </ShadSelect>
                                        <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</Button>
                                        <div className="px-2 text-sm">{page} / {totalPages}</div>
                                        <Button variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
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
                                                    isLoading={studentsLoading}
                                                />
                                            )}
                                        />
                                        {messageErrors.studentId && <div className="text-red-500 text-xs">{messageErrors.studentId.message}</div>}
                                        {recipientLoading && <p className="mt-2 text-sm text-slate-500">Checking who it goes to…</p>}
                                        {recipient && !recipientProblem && !recipientLoading && (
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
                                        disabled={messageIsSubmitting || !!recipientProblem || recipientLoading}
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

            {/* Add */}
            <AddGuardianDialog
                open={!!adding}
                onClose={() => setAdding(null)}
                studentOptions={studentOptions}
                studentsLoading={studentsLoading}
                presetStudentId={adding?.studentId}
                onAdded={(text) => setNotice({ tone: "success", text })}
            />

            {/* Edit: details, SMS opt-out, and which students they're primary for */}
            <Dialog open={!!editingGuardian} onOpenChange={(open) => !open && setEditingGuardian(null)}>
                <DialogContent className="top-10 md:top-10 !translate-y-0 max-w-lg">
                    <DialogTitle>Edit guardian</DialogTitle>
                    <form onSubmit={handleEditSubmit} className="space-y-4 mt-2">
                        <div className="grid gap-4 sm:grid-cols-2">
                            {([
                                ["editFirstName", "firstName", "First name *", "text", true],
                                ["editLastName", "lastName", "Last name *", "text", true],
                                ["editEmail", "email", "Email", "email", false],
                                ["editPhone", "phone", "Phone", "text", false],
                            ] as const).map(([id, name, label, type, required]) => (
                                <div key={id}>
                                    <Label htmlFor={id}>{label}</Label>
                                    <Input
                                        id={id}
                                        name={name}
                                        type={type}
                                        value={editForm?.[name] || ""}
                                        onChange={(e) => editForm && setEditForm({ ...editForm, [name]: e.target.value })}
                                        required={required}
                                    />
                                </div>
                            ))}
                        </div>
                        <div className="flex items-start justify-between gap-4 rounded-md border p-3">
                            <div>
                                <Label htmlFor="editSmsOptOut" className="text-sm font-medium">Asked not to get SMS</Label>
                                <p className="text-xs text-slate-500">SMS sends skip them (and aren't charged). Email still reaches them.</p>
                            </div>
                            <Switch
                                id="editSmsOptOut"
                                checked={!!editForm?.smsOptOut}
                                onCheckedChange={(v) => editForm && setEditForm({ ...editForm, smsOptOut: v })}
                            />
                        </div>
                        {!!editingGuardian?.students.length && (
                            <div>
                                <div className="text-sm font-medium text-slate-900">Students</div>
                                <p className="mb-2 text-xs text-slate-500">Messages to a student go to their primary guardian.</p>
                                <ul className="divide-y rounded-md border">
                                    {editingGuardian.students.map((sg) => {
                                        const key = `${sg.student?.id}-${editingGuardian.id}`;
                                        return (
                                            <li key={sg.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                                                <span>
                                                    {studentName(sg.student)}
                                                    {sg.student?.class_name && <span className="text-xs text-slate-500"> · {sg.student.class_name}</span>}
                                                    {sg.relation && <span className="text-xs italic text-slate-500"> ({sg.relation})</span>}
                                                </span>
                                                {sg.is_primary ? (
                                                    <span className="rounded-md bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">Primary</span>
                                                ) : (
                                                    sg.student?.id && (
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            className="h-7 px-2 text-xs"
                                                            disabled={setPrimaryLoading === key}
                                                            onClick={() => handleSetPrimary(sg.student!.id, editingGuardian.id)}
                                                        >
                                                            {setPrimaryLoading === key ? "Setting…" : "Make primary"}
                                                        </Button>
                                                    )
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                                <p className="mt-2 text-xs text-slate-500">To link or unlink students, open the student under Students → Student Details.</p>
                            </div>
                        )}
                        {editError && <div className="text-red-500 text-xs">{editError}</div>}
                        <SubmitButton loading={updateGuardianMutation.isPending} disabled={updateGuardianMutation.isPending} text="Save changes" className="w-full" />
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
