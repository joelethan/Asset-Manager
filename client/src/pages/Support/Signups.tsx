import { useUrlTab } from "@/hooks/use-url-tab";
import { AppLayout } from "@/components/layout/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { signupsApi, type ApprovalStatus, type Signup } from "@/lib/api";
import { fetchJson, REFRESH_ON_OPEN } from "@/lib/fetch-json";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";

const fmt = (d: string) =>
  new Date(d).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

type Pending = { signup: Signup; decision: "APPROVE" | "REJECT" };

/**
 * Support approves or rejects self-registered accounts. Until approved, a person can sign in and be invited
 * to schools, but can't create a school of their own.
 */
export default function Signups() {
  const qc = useQueryClient();
  const [tab, setTab] = useUrlTab<ApprovalStatus>(["PENDING", "APPROVED", "REJECTED"], "PENDING");
  const [q, setQ] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const signups = useQuery({
    queryKey: ["support", "signups", tab],
    queryFn: () => fetchJson<Signup[]>(signupsApi.list(tab)),
    ...REFRESH_ON_OPEN,
  });

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const all = signups.data ?? [];
    if (!term) return all;
    return all.filter((s) =>
      [s.first_name, s.last_name, s.email, s.phone ?? ""].some((v) => v.toLowerCase().includes(term)),
    );
  }, [signups.data, q]);

  const open = (signup: Signup, decision: Pending["decision"]) => {
    setReason("");
    setStatus(null);
    setPending({ signup, decision });
  };

  const decide = async () => {
    if (!pending) return;
    setSaving(true);
    try {
      const res = await signupsApi.decide(pending.signup.id, pending.decision, reason.trim() || undefined);
      const payload = await res.json().catch(() => ({}));
      if (res.ok) {
        const name = `${pending.signup.first_name} ${pending.signup.last_name}`;
        setStatus({
          type: "success",
          text: pending.decision === "APPROVE" ? `${name} is approved and has been emailed.` : `${name}'s sign-up was rejected.`,
        });
        setPending(null);
        qc.invalidateQueries({ queryKey: ["support", "signups"] });
      } else {
        const msg = Array.isArray(payload?.message) ? payload.message.join(", ") : payload?.message;
        setStatus({ type: "error", text: msg || "Something went wrong." });
        setPending(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const approving = pending?.decision === "APPROVE";

  return (
    <AppLayout title="Sign-ups" description="People who registered themselves. Approve them before they can create a school.">
      <div className="space-y-4">
        {status && (
          <div
            className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${
              status.type === "success" ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {status.type === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            {status.text}
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs value={tab} onValueChange={(v) => setTab(v as ApprovalStatus)}>
            <TabsList>
              <TabsTrigger value="PENDING">Waiting</TabsTrigger>
              <TabsTrigger value="APPROVED">Approved</TabsTrigger>
              <TabsTrigger value="REJECTED">Rejected</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="flex items-center gap-2">
            <Input
              placeholder="Search name, email or phone"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="sm:w-72"
            />
            <Button
              variant="outline"
              onClick={() => signups.refetch()}
              disabled={signups.isFetching}
              title="Load the latest sign-ups"
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${signups.isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>

        <Card className="border-slate-200">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Phone</th>
                    <th className="px-3 py-2">Signed up</th>
                    {tab !== "PENDING" && <th className="px-3 py-2">Decided</th>}
                    {tab === "REJECTED" && <th className="px-3 py-2">Reason</th>}
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {signups.isLoading && (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-slate-500">Loading…</td>
                    </tr>
                  )}
                  {signups.isError && (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-red-600">Couldn't load sign-ups.</td>
                    </tr>
                  )}
                  {!signups.isLoading && !signups.isError && rows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                        {q ? "No sign-ups match your search." : tab === "PENDING" ? "No one is waiting for approval." : "Nothing here yet."}
                      </td>
                    </tr>
                  )}
                  {rows.map((s) => (
                    <tr key={s.id} className="border-b last:border-0">
                      <td className="px-3 py-2 font-medium">{s.first_name} {s.last_name}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span>{s.email}</span>
                          {s.email_verified ? (
                            <Badge variant="secondary">Verified</Badge>
                          ) : (
                            <Badge variant="outline">Not verified</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2">{s.phone ?? "—"}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{fmt(s.created_at)}</td>
                      {tab !== "PENDING" && (
                        <td className="px-3 py-2 whitespace-nowrap">{s.approval_decided_at ? fmt(s.approval_decided_at) : "—"}</td>
                      )}
                      {tab === "REJECTED" && <td className="px-3 py-2 max-w-xs">{s.approval_reason ?? "—"}</td>}
                      <td className="px-3 py-2">
                        <div className="flex justify-end gap-2">
                          {s.approval_status !== "APPROVED" && (
                            <Button size="sm" onClick={() => open(s, "APPROVE")}>Approve</Button>
                          )}
                          {s.approval_status !== "REJECTED" && (
                            <Button size="sm" variant="outline" onClick={() => open(s, "REJECT")}>Reject</Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!pending} onOpenChange={(o) => !o && !saving && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {approving ? "Approve" : "Reject"} {pending?.signup.first_name} {pending?.signup.last_name}?
            </DialogTitle>
            <DialogDescription>
              {approving
                ? "They'll be able to create a school, and they're emailed that they've been approved."
                : "They won't be able to create a school. They're emailed the decision, with the reason if you give one. You can approve them later."}
            </DialogDescription>
          </DialogHeader>
          {!approving && (
            <div className="space-y-2">
              <Label htmlFor="reject-reason">Reason (optional, sent to them)</Label>
              <Textarea
                id="reject-reason"
                value={reason}
                maxLength={1000}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. We couldn't confirm the school's details"
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPending(null)} disabled={saving}>Cancel</Button>
            <Button variant={approving ? "default" : "destructive"} onClick={decide} disabled={saving}>
              {saving ? "Saving…" : approving ? "Approve" : "Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
