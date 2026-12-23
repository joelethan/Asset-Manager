import { AppLayout } from "@/components/layout/AppLayout";
import { RefreshButton } from "@/components/common/RefreshButton";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentRole } from "@/context/TenantContext";
import { supportApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { fetchJson, REFRESH_ON_OPEN } from "@/lib/fetch-json";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Plus } from "lucide-react";
import { FormEvent, useState } from "react";
import { Link } from "wouter";

export interface Ticket {
  id: string;
  number: number;
  subject: string;
  description: string;
  category: string;
  status: string;
  source: string;
  created_at: string;
  updated_at: string;
  school: { id: string; name: string } | null;
  user: { id: string; first_name: string; last_name: string; email: string } | null;
}

export const STATUS_LABEL: Record<string, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};
export const CATEGORY_LABEL: Record<string, string> = {
  HOW_TO: "How to",
  BUG: "Something's broken",
  ACCOUNT: "Account",
  BILLING: "Billing",
  OTHER: "Other",
};

export function StatusBadge({ status }: { status: string }) {
  const variant = status === "OPEN" ? "default" : status === "IN_PROGRESS" ? "secondary" : "outline";
  return <Badge variant={variant}>{STATUS_LABEL[status] ?? status}</Badge>;
}

const fmt = (d: string) => new Date(d).toLocaleDateString();

/** Support tickets: staff see their own (school admins see the school's); support sees every school's. */
export default function SupportTickets() {
  const role = useCurrentRole();
  const isSupport = role === "SUPER_ADMIN";
  const [status, setStatus] = useState<string>("ALL");
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<number | null>(null);

  const tickets = useQuery({
    queryKey: ["support", "tickets", status],
    queryFn: () => fetchJson<Ticket[]>(supportApi.list(status === "ALL" ? undefined : status)),
    ...REFRESH_ON_OPEN,
  });

  return (
    <AppLayout
      title={isSupport ? "Support tickets" : "Support"}
      description={
        isSupport
          ? "Questions and problems from every school"
          : role === "SCHOOL_ADMIN"
            ? "Your school's questions to Atom support"
            : "Your questions to Atom support"
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              {Object.entries(STATUS_LABEL).map(([v, l]) => (
                <SelectItem key={v} value={v}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <RefreshButton onRefresh={() => tickets.refetch()} refreshing={tickets.isRefetching} />
          {!isSupport && (
            <Button className="ml-auto" onClick={() => setCreating(true)}>
              <Plus className="mr-1 h-4 w-4" /> New ticket
            </Button>
          )}
        </div>

        {created && (
          <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4" /> Ticket #{created} sent to Atom support. They'll reply by email.
          </div>
        )}

        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-medium">#</th>
                    <th className="px-3 py-2 font-medium">Subject</th>
                    {isSupport && <th className="px-3 py-2 font-medium">School</th>}
                    <th className="px-3 py-2 font-medium">Opened by</th>
                    <th className="px-3 py-2 font-medium">Category</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Opened</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.isLoading ? (
                    [0, 1, 2].map((i) => (
                      <tr key={i} className="border-b border-slate-100">
                        <td colSpan={7} className="px-3 py-3">
                          <div className="h-4 animate-pulse rounded bg-slate-100" />
                        </td>
                      </tr>
                    ))
                  ) : tickets.isError ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-red-600">
                        Couldn't load tickets.
                      </td>
                    </tr>
                  ) : !tickets.data?.length ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                        No tickets yet. Questions that "Ask Atom" can't answer appear here.
                      </td>
                    </tr>
                  ) : (
                    tickets.data.map((t) => (
                      <tr key={t.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="px-3 py-2 text-slate-500">#{t.number}</td>
                        <td className="px-3 py-2">
                          <Link href={`/support/${t.id}`} className="font-medium text-primary hover:underline">
                            {t.subject}
                          </Link>
                        </td>
                        {isSupport && <td className="px-3 py-2">{t.school?.name ?? "—"}</td>}
                        <td className="px-3 py-2">{t.user ? `${t.user.first_name} ${t.user.last_name}` : "—"}</td>
                        <td className="px-3 py-2">{CATEGORY_LABEL[t.category] ?? t.category}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={t.status} />
                        </td>
                        <td className="px-3 py-2 text-slate-500">{fmt(t.created_at)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      <NewTicketDialog open={creating} onClose={() => setCreating(false)} onCreated={setCreated} />
    </AppLayout>
  );
}

function NewTicketDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (n: number) => void;
}) {
  const qc = useQueryClient();
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("HOW_TO");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await supportApi.create({ subject: subject.trim(), description: description.trim(), category });
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't send the ticket."));
      const t = await res.json();
      onCreated(t.number);
      qc.invalidateQueries({ queryKey: ["support", "tickets"] });
      setSubject("");
      setDescription("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send the ticket.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>New support ticket</DialogTitle>
            <DialogDescription>Tell Atom support what you need. They'll reply by email.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            <Label htmlFor="t-subject">Subject</Label>
            <Input id="t-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} required minLength={3} />
          </div>
          <div className="space-y-1">
            <Label>Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(CATEGORY_LABEL).map(([v, l]) => (
                  <SelectItem key={v} value={v}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="t-desc">What happened?</Label>
            <Textarea
              id="t-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              maxLength={5000}
              required
              minLength={3}
              placeholder="What you were trying to do, what you expected, and any error message"
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Sending..." : "Send ticket"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
