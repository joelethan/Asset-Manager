import { useUrlTab } from "@/hooks/use-url-tab";
import { RefreshButton } from "@/components/common/RefreshButton";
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
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Loader2, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppLayout } from "../components/layout/AppLayout";
import { Card, CardContent, CardHeader } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Skeleton } from "../components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { PeopleTab } from "../components/users/PeopleTab";
import { adminApi } from "../lib/api";
import { errorMessage } from "../lib/chat-stream";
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
    const userRole = useCurrentRole();
    // "people" replaced the old Staff and School Admins tabs; their old links open People
    const [activeTab, setActiveTab] = useUrlTab(["people", "superAdmins"], "people");
    const [search, setSearch] = useState("");
    const [resettingUserId, setResettingUserId] = useState<string | null>(null);
    const [pendingResetUser, setPendingResetUser] = useState<SystemUser | null>(null);
    const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    useEffect(() => {
        if (!statusMessage) return;
        const timeout = window.setTimeout(() => setStatusMessage(null), 4000);
        return () => window.clearTimeout(timeout);
    }, [statusMessage]);

    const handleTriggerReset = (user: SystemUser) => setPendingResetUser(user);

    const confirmTriggerReset = async () => {
        if (!pendingResetUser) return;
        const userId = pendingResetUser.id;
        setResettingUserId(userId);
        setPendingResetUser(null);
        try {
            const response = await adminApi.triggerUserPasswordReset(userId);
            if (!response.ok) throw new Error(await errorMessage(response, "Unable to send reset email."));
            const payload = await response.json().catch(() => ({}));
            setStatusMessage({ type: "success", text: payload?.message || "Reset email sent successfully." });
        } catch (err) {
            setStatusMessage({ type: "error", text: err instanceof Error ? err.message : "Unable to send reset email." });
        } finally {
            setResettingUserId(null);
        }
    };

    // Support only, fetched when the tab is open
    const superAdminsQuery = useQuery({
        queryKey: ["system-users", "super-admins"],
        queryFn: () => fetchJson<SystemUser[]>(adminApi.listSuperAdmins()),
        enabled: userRole === "SUPER_ADMIN" && activeTab === "superAdmins",
        ...REFRESH_ON_OPEN,
    });
    const superAdmins = superAdminsQuery.data ?? [];
    const loading = superAdminsQuery.isLoading;
    const error = superAdminsQuery.isError ? "Failed to load super admins." : null;

    const filteredSuperAdmins = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return superAdmins;
        return superAdmins.filter((u) => [u.firstName, u.lastName, u.email].some((v) => v.toLowerCase().includes(q)));
    }, [superAdmins, search]);

    return (
        <AppLayout
            title="System Users"
            description="Everyone who works at your school: admins, teachers and bursars."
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
                    {statusMessage.type === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
                    <span>{statusMessage.text}</span>
                </div>
            )}

            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                {userRole === "SUPER_ADMIN" && (
                    <TabsList className="flex w-full justify-start overflow-x-auto overflow-y-hidden md:grid md:grid-cols-2 border-b">
                        <TabsTrigger value="people">People</TabsTrigger>
                        <TabsTrigger value="superAdmins">Super Admins</TabsTrigger>
                    </TabsList>
                )}
                <TabsContent value="people">
                    <PeopleTab onStatus={setStatusMessage} />
                </TabsContent>
                {userRole === "SUPER_ADMIN" && (
                    <TabsContent value="superAdmins">
                        <Card className="border-slate-200">
                            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                <Input
                                    placeholder="Search name or email"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    className="max-w-xs"
                                />
                                <RefreshButton onRefresh={() => superAdminsQuery.refetch()} refreshing={superAdminsQuery.isRefetching} />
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
                                            {loading && filteredSuperAdmins.length === 0 ? (
                                                [...Array(6)].map((_, i) => (
                                                    <tr key={i} className="border-t">
                                                        <td className="px-3 py-2"><Skeleton className="h-4 w-24" /></td>
                                                        <td className="px-3 py-2"><Skeleton className="h-4 w-32" /></td>
                                                        <td className="px-3 py-2"><Skeleton className="h-4 w-20" /></td>
                                                        <td className="px-3 py-2"><Skeleton className="h-4 w-20" /></td>
                                                        <td className="px-3 py-2"><Skeleton className="h-4 w-28" /></td>
                                                        <td className="px-3 py-2 text-right"><Skeleton className="h-4 w-16 ml-auto" /></td>
                                                    </tr>
                                                ))
                                            ) : error ? (
                                                <tr>
                                                    <td colSpan={6} className="py-4 text-sm text-red-600">{error} Refresh to try again.</td>
                                                </tr>
                                            ) : filteredSuperAdmins.length === 0 ? (
                                                <tr>
                                                    <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                                                        {search.trim() ? "No super admin matches this search." : "No super admins yet."}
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
                                                                {resettingUserId === u.id ? "Sending..." : "Send reset link"}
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
        </AppLayout>
    );
}
