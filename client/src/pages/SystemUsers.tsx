import { useUrlTab } from "@/hooks/use-url-tab";
import { useCurrentRole } from "@/context/TenantContext";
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
import { Button } from "@/components/ui/button";
import { useProfile } from "@/context/ProfileContext";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Loader2, Mail, RotateCcw, UserPlus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppLayout } from "../components/layout/AppLayout";
import { Card, CardContent, CardHeader } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { StaffTab } from "../components/users/StaffTab";
import { AddUserDialog } from "../components/users/AddUserDialog";
import { EditRoleDialog } from "../components/users/EditRoleDialog";
import { adminApi, usersApi } from "../lib/api";
import { SCHOOL_ADMIN_OPTION } from "../lib/roles";
import { fetchJson, REFRESH_ON_OPEN } from "../lib/fetch-json";

interface SystemUser {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    isActive: boolean;
    emailVerified: boolean;
    createdAt: string;
}

export default function SystemUsers() {
    const { profile } = useProfile();
    const userRole = useCurrentRole();
    const [activeTab, setActiveTab] = useUrlTab(["staff", "schoolAdmins", "superAdmins"], "staff");
    const [search, setSearch] = useState("");
    const [resettingUserId, setResettingUserId] = useState<string | null>(null);
    const [pendingResetUser, setPendingResetUser] = useState<SystemUser | null>(null);
    const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    useEffect(() => {
        if (!statusMessage) return;

        const timeout = window.setTimeout(() => {
            setStatusMessage(null);
        }, 4000);

        return () => window.clearTimeout(timeout);
    }, [statusMessage]);

    const handleTriggerReset = (user: SystemUser) => {
        setPendingResetUser(user);
    };

    const confirmTriggerReset = async () => {
        if (!pendingResetUser) return;

        const userId = pendingResetUser.id;
        setResettingUserId(userId);
        setPendingResetUser(null);

        try {
            const response = await adminApi.triggerUserPasswordReset(userId);
            const payload = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(payload?.message || payload?.error?.message || "Unable to send reset email.");
            }

            setStatusMessage({
                type: "success",
                text: payload?.message || "Reset email sent successfully.",
            });
        } catch (err) {
            setStatusMessage({
                type: "error",
                text: err instanceof Error ? err.message : "Unable to send reset email.",
            });
        } finally {
            setResettingUserId(null);
        }
    };

    // Each list is fetched only when its tab is open (the Staff tab fetches its own
    // list when mounted). Cached data shows instantly and is refreshed in the background
    // each time the tab is opened again.
    const schoolAdminsQuery = useQuery({
        queryKey: ["system-users", "school-admins", profile?.id],
        queryFn: () => fetchJson<SystemUser[]>(adminApi.listSchoolAdmins()),
        enabled: !!profile && activeTab === "schoolAdmins",
        ...REFRESH_ON_OPEN,
    });
    const superAdminsQuery = useQuery({
        queryKey: ["system-users", "super-admins", profile?.id],
        queryFn: () => fetchJson<SystemUser[]>(adminApi.listSuperAdmins()),
        enabled: userRole === "SUPER_ADMIN" && activeTab === "superAdmins",
        ...REFRESH_ON_OPEN,
    });
    const schoolAdmins = schoolAdminsQuery.data ?? [];
    const superAdmins = superAdminsQuery.data ?? [];
    const loading = schoolAdminsQuery.isLoading || superAdminsQuery.isLoading;
    const error = schoolAdminsQuery.isError || superAdminsQuery.isError ? "Failed to load system users." : null;
    const refreshing = schoolAdminsQuery.isFetching || superAdminsQuery.isFetching;

    // School admins add and remove other admins of their school here (support adds the
    // first admin when a school is created). You can't remove yourself or the last admin.
    const queryClient = useQueryClient();
    const isSchoolAdmin = userRole === "SCHOOL_ADMIN";
    const [addAdminOpen, setAddAdminOpen] = useState(false);
    const [editingAdmin, setEditingAdmin] = useState<SystemUser | null>(null);
    const [pendingRemoveAdmin, setPendingRemoveAdmin] = useState<SystemUser | null>(null);
    const [removingAdmin, setRemovingAdmin] = useState(false);
    const reloadAdmins = () => queryClient.invalidateQueries({ queryKey: ["system-users", "school-admins"] });
    const activeAdminCount = schoolAdmins.filter((u) => u.isActive).length;
    const removeAdminBlockedReason = (u: SystemUser) =>
        u.id === profile?.id
            ? "You can't remove yourself"
            : activeAdminCount <= 1
                ? "Add another admin before removing the last one"
                : null;
    const confirmRemoveAdmin = async () => {
        if (!pendingRemoveAdmin) return;
        const u = pendingRemoveAdmin;
        setRemovingAdmin(true);
        try {
            const res = await usersApi.removeFromSchool(u.id);
            const payload = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(payload?.message || "Unable to remove this admin.");
            setStatusMessage({ type: "success", text: `${u.firstName} ${u.lastName} was removed from this school.` });
            reloadAdmins();
        } catch (err) {
            setStatusMessage({ type: "error", text: err instanceof Error ? err.message : "Unable to remove this admin." });
        } finally {
            setRemovingAdmin(false);
            setPendingRemoveAdmin(null);
        }
    };

    const filteredSchoolAdmins = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return schoolAdmins;
        return schoolAdmins.filter((u) =>
            [u.firstName, u.lastName, u.email].some((v) => v.toLowerCase().includes(q))
        );
    }, [schoolAdmins, search]);

    const filteredSuperAdmins = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return superAdmins;
        return superAdmins.filter((u) =>
            [u.firstName, u.lastName, u.email].some((v) => v.toLowerCase().includes(q))
        );
    }, [superAdmins, search]);

    return (
        <AppLayout
            title="System Users"
            description="Manage your school's staff (admins, teachers, bursars)."
            breadcrumbs={[{ label: "System Users" }]}
        >
            {statusMessage && (
                <div
                    className={`mb-4 flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${statusMessage.type === "success"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-red-200 bg-red-50 text-red-800"
                        }`}
                    role="status"
                    aria-live="polite"
                >
                    {statusMessage.type === "success" ? (
                        <CheckCircle2 className="h-4 w-4" />
                    ) : (
                        <AlertCircle className="h-4 w-4" />
                    )}
                    <span>{statusMessage.text}</span>
                </div>
            )}

            {/* {refreshing && !loading && (
                <p className="mb-2 flex items-center gap-2 text-xs text-slate-500" aria-live="polite">
                    <Loader2 className="h-3 w-3 animate-spin" /> Refreshing…
                </p>
            )} */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className={`flex w-full justify-start overflow-x-auto overflow-y-hidden md:grid border-b ${userRole === "SUPER_ADMIN" ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
                    <TabsTrigger value="staff">Staff</TabsTrigger>
                    <TabsTrigger value="schoolAdmins">School Admins</TabsTrigger>
                    {userRole === "SUPER_ADMIN" && (
                        <TabsTrigger value="superAdmins">Super Admins</TabsTrigger>
                    )}
                </TabsList>
                <TabsContent value="staff">
                    <StaffTab onStatus={setStatusMessage} />
                </TabsContent>
                <TabsContent value="schoolAdmins">
                    <Card className="border-slate-200">
                        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                            <Input
                                placeholder="Search by name or email..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="max-w-xs"
                            />
                            {isSchoolAdmin && (
                                <Button onClick={() => setAddAdminOpen(true)} className="inline-flex items-center gap-2">
                                    <UserPlus className="h-4 w-4" />
                                    Add school admin
                                </Button>
                            )}
                        </CardHeader>
                        <CardContent>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left table-auto border-collapse">
                                    <thead>
                                        <tr className="bg-gray-100">
                                            <th className="px-3 py-2 text-sm font-medium">Name</th>
                                            <th className="px-3 py-2 text-sm font-medium">Email</th>
                                            <th className="px-3 py-2 text-sm font-medium">Status</th>
                                            <th className="px-3 py-2 text-sm font-medium">Email Verified</th>
                                            <th className="px-3 py-2 text-sm font-medium">Created</th>
                                            <th className="px-3 py-2 text-sm font-medium text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loading && filteredSchoolAdmins.length === 0 ? (
                                            [...Array(6)].map((_, i) => (
                                                <tr key={i} className="border-t">
                                                    <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-24" /></td>
                                                    <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-32" /></td>
                                                    <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-20" /></td>
                                                    <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-20" /></td>
                                                    <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-28" /></td>
                                                    <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-28 ml-auto" /></td>
                                                </tr>
                                            ))
                                        ) : error ? (
                                            <tr>
                                                <td colSpan={6} className="text-red-500 text-xs py-4">{error}</td>
                                            </tr>
                                        ) : filteredSchoolAdmins.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} className="py-8">
                                                    <div className="flex flex-col items-center justify-center text-center">
                                                        <svg className="w-12 h-12 text-gray-300 mb-3" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 17v.01M12 7v6m0 8a9 9 0 100-18 9 9 0 000 18z" />
                                                        </svg>
                                                        <div className="text-base font-medium text-gray-700 mb-1">No school admins found</div>
                                                        <div className="text-sm text-gray-500 text-center max-w-xs">There are no school admins available.</div>
                                                    </div>
                                                </td>
                                            </tr>
                                        ) : (
                                            filteredSchoolAdmins.map((u) => (
                                                <tr key={u.id} className="border-t">
                                                    <td className="px-3 py-2">{u.firstName} {u.lastName}</td>
                                                    <td className="px-3 py-2">{u.email}</td>
                                                    <td className="px-3 py-2">{u.isActive ? "Active" : "Inactive"}</td>
                                                    <td className="px-3 py-2">{u.emailVerified ? "Yes" : "No"}</td>
                                                    <td className="px-3 py-2">{new Date(u.createdAt).toLocaleDateString()}</td>
                                                    <td className="px-3 py-2 text-right space-x-2 whitespace-nowrap">
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => handleTriggerReset(u)}
                                                            disabled={resettingUserId === u.id}
                                                            className="inline-flex items-center gap-2"
                                                        >
                                                            {resettingUserId === u.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                                                            {resettingUserId === u.id ? "Sending..." : "Reset link"}
                                                        </Button>
                                                        {isSchoolAdmin && (
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() => setEditingAdmin(u)}
                                                                disabled={!!removeAdminBlockedReason(u)}
                                                                title={removeAdminBlockedReason(u) ?? "Change their role at this school"}
                                                            >
                                                                Edit role
                                                            </Button>
                                                        )}
                                                        {isSchoolAdmin && (
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                size="sm"
                                                                className="text-red-600 hover:text-red-700"
                                                                onClick={() => setPendingRemoveAdmin(u)}
                                                                disabled={!!removeAdminBlockedReason(u)}
                                                                title={removeAdminBlockedReason(u) ?? "Remove from this school"}
                                                            >
                                                                Remove
                                                            </Button>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
                {userRole === "SUPER_ADMIN" && (
                    <TabsContent value="superAdmins">
                        <Card className="border-slate-200">
                            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                <Input
                                    placeholder="Search by name or email..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    className="max-w-xs"
                                />
                            </CardHeader>
                            <CardContent>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left table-auto border-collapse">
                                        <thead>
                                            <tr className="bg-gray-100">
                                                <th className="px-3 py-2 text-sm font-medium">Name</th>
                                                <th className="px-3 py-2 text-sm font-medium">Email</th>
                                                <th className="px-3 py-2 text-sm font-medium">Status</th>
                                                <th className="px-3 py-2 text-sm font-medium">Email Verified 1</th>
                                                <th className="px-3 py-2 text-sm font-medium">Created</th>
                                                <th className="px-3 py-2 text-sm font-medium text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {loading && filteredSuperAdmins.length === 0 ? (
                                                [...Array(6)].map((_, i) => (
                                                    <tr key={i} className="border-t">
                                                        <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-24" /></td>
                                                        <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-32" /></td>
                                                        <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-20" /></td>
                                                        <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-20" /></td>
                                                        <td className="px-3 py-2"><div className="h-4 bg-gray-200 rounded w-28" /></td>
                                                        <td className="px-3 py-2 text-right"><div className="h-4 bg-gray-200 rounded w-16 ml-auto" /></td>
                                                    </tr>
                                                ))
                                            ) : error ? (
                                                <tr>
                                                    <td colSpan={6} className="text-red-500 text-xs py-4">{error}</td>
                                                </tr>
                                            ) : filteredSuperAdmins.length === 0 ? (
                                                <tr>
                                                    <td colSpan={6} className="py-8">
                                                        <div className="flex flex-col items-center justify-center text-center">
                                                            <svg className="w-12 h-12 text-gray-300 mb-3" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
                                                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 17v.01M12 7v6m0 8a9 9 0 100-18 9 9 0 000 18z" />
                                                            </svg>
                                                            <div className="text-base font-medium text-gray-700 mb-1">No super admins found</div>
                                                            <div className="text-sm text-gray-500 text-center max-w-xs">There are no super admins available.</div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ) : (
                                                filteredSuperAdmins.map((u) => (
                                                    <tr key={u.id} className="border-t">
                                                        <td className="px-3 py-2">{u.firstName} {u.lastName}</td>
                                                        <td className="px-3 py-2">{u.email}</td>
                                                        <td className="px-3 py-2">{u.isActive ? "Active" : "Inactive"}</td>
                                                        <td className="px-3 py-2">{u.emailVerified ? "Yes" : "No"}</td>
                                                        <td className="px-3 py-2">{new Date(u.createdAt).toLocaleDateString()}</td>
                                                        <td className="px-3 py-2 text-right">
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() => handleTriggerReset(u)}
                                                                disabled={resettingUserId === u.id}
                                                                className="inline-flex items-center gap-2"
                                                            >
                                                                {resettingUserId === u.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                                                                {resettingUserId === u.id ? "Sending..." : "Reset link"}
                                                            </Button>
                                                        </td>
                                                    </tr>
                                                ))
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>
                )}
            </Tabs>

            <AlertDialog
                open={Boolean(pendingResetUser)}
                onOpenChange={(open) => {
                    if (!open) setPendingResetUser(null);
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Send password reset link?</AlertDialogTitle>
                        <AlertDialogDescription>
                            {pendingResetUser
                                ? `This will email ${pendingResetUser.firstName} ${pendingResetUser.lastName} (${pendingResetUser.email}) a secure reset link. The user will choose their own new password.`
                                : "This will send a password reset link to the selected user."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setPendingResetUser(null)}>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={confirmTriggerReset}>
                            Send reset link
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <EditRoleDialog
                person={editingAdmin ? { id: editingAdmin.id, name: `${editingAdmin.firstName} ${editingAdmin.lastName}`, role: "SCHOOL_ADMIN" } : null}
                onClose={() => setEditingAdmin(null)}
                onStatus={setStatusMessage}
                onChanged={() => {
                    reloadAdmins();
                    queryClient.invalidateQueries({ queryKey: ["system-users", "staff"] });
                }}
            />

            <AddUserDialog
                open={addAdminOpen}
                onOpenChange={setAddAdminOpen}
                title="Add school admin"
                submitLabel="Add school admin"
                roles={[SCHOOL_ADMIN_OPTION]}
                onStatus={setStatusMessage}
                onAdded={reloadAdmins}
            />

            <AlertDialog open={!!pendingRemoveAdmin} onOpenChange={(o) => { if (!o) setPendingRemoveAdmin(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Remove this admin from the school?</AlertDialogTitle>
                        <AlertDialogDescription>
                            {pendingRemoveAdmin
                                ? `${pendingRemoveAdmin.firstName} ${pendingRemoveAdmin.lastName} will lose access to this school straight away. Their Atom account and any other schools they work at are not affected.`
                                : ""}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={removingAdmin}>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={confirmRemoveAdmin} disabled={removingAdmin} className="bg-red-600 hover:bg-red-700">
                            {removingAdmin ? "Removing..." : "Remove"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppLayout>
    );
}
