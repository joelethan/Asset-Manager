import { AppLayout } from "@/components/layout/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentRole } from "@/context/TenantContext";
import { supportApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { fetchJson, REFRESH_ON_OPEN } from "@/lib/fetch-json";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { Link, useRoute } from "wouter";
import { CATEGORY_LABEL, STATUS_LABEL, StatusBadge, type Ticket } from "./Tickets";

interface TicketWithComments extends Ticket {
  comments: {
    id: string;
    body: string;
    internal: boolean;
    created_at: string;
    author: { id: string; first_name: string; last_name: string } | null;
  }[];
}

export default function TicketDetail() {
  const [, params] = useRoute("/support/:id");
  const id = params?.id ?? "";
  const isSupport = useCurrentRole() === "SUPER_ADMIN";
  const qc = useQueryClient();

  const ticket = useQuery({
    queryKey: ["support", "ticket", id],
    queryFn: () => fetchJson<TicketWithComments>(supportApi.get(id)),
    enabled: !!id,
    ...REFRESH_ON_OPEN,
  });
  const t = ticket.data;

  const [status, setStatus] = useState("");
  const [reply, setReply] = useState("");
  const [internal, setInternal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  useEffect(() => {
    if (t) setStatus(t.status);
  }, [t?.status]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!t) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await supportApi.update(t.id, {
        status: status !== t.status ? status : undefined,
        reply: reply.trim() || undefined,
        internal,
      });
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't update the ticket."));
      qc.setQueryData(["support", "ticket", id], await res.json());
      qc.invalidateQueries({ queryKey: ["support", "tickets"] });
      setReply("");
      setInternal(false);
      setMsg({
        type: "success",
        text: internal ? "Internal note saved." : "Saved. The person who opened it has been emailed.",
      });
    } catch (err) {
      setMsg({ type: "error", text: err instanceof Error ? err.message : "Couldn't update the ticket." });
    } finally {
      setSaving(false);
    }
  };

  const changed = !!t && (status !== t.status || !!reply.trim());

  return (
    <AppLayout title={t ? `Ticket #${t.number}` : "Ticket"} description={t?.subject}>
      <div className="space-y-4">
        <Link href="/support" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
          <ArrowLeft className="h-4 w-4" /> All tickets
        </Link>

        {ticket.isLoading ? (
          <div className="h-40 animate-pulse rounded-lg bg-slate-100" />
        ) : ticket.isError || !t ? (
          <p className="text-red-600">Couldn't load this ticket.</p>
        ) : (
          <>
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center gap-2 space-y-0">
                <CardTitle className="mr-auto text-lg">{t.subject}</CardTitle>
                <Badge variant="outline">{CATEGORY_LABEL[t.category] ?? t.category}</Badge>
                <StatusBadge status={t.status} />
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="text-slate-500">
                  Opened {new Date(t.created_at).toLocaleString()}
                  {t.user && ` by ${t.user.first_name} ${t.user.last_name}`}
                  {isSupport && t.user && ` (${t.user.email})`}
                  {isSupport && t.school && ` · ${t.school.name}`}
                  {t.source === "CHAT" && " · from Ask Atom"}
                </p>
                <p className="whitespace-pre-wrap text-slate-800">{t.description}</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Replies</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {t.comments.length === 0 ? (
                  <p className="text-slate-500">No replies yet. Atom support will reply by email and here.</p>
                ) : (
                  t.comments.map((c) => (
                    <div
                      key={c.id}
                      className={`rounded-md border px-3 py-2 ${c.internal ? "border-amber-200 bg-amber-50" : "border-slate-200"}`}
                    >
                      <p className="text-xs text-slate-500">
                        {c.author ? `${c.author.first_name} ${c.author.last_name}` : "Atom support"} ·{" "}
                        {new Date(c.created_at).toLocaleString()}
                        {c.internal && " · internal note"}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-slate-800">{c.body}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {isSupport && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Update ticket</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={save} className="space-y-3">
                    <div className="space-y-1">
                      <Label>Status</Label>
                      <Select value={status} onValueChange={setStatus}>
                        <SelectTrigger className="w-48">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(STATUS_LABEL).map(([v, l]) => (
                            <SelectItem key={v} value={v}>
                              {l}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="reply">Reply</Label>
                      <Textarea id="reply" value={reply} onChange={(e) => setReply(e.target.value)} rows={4} maxLength={5000} />
                    </div>
                    <label className="flex items-center gap-2 text-sm text-slate-600">
                      <Checkbox checked={internal} onCheckedChange={(v) => setInternal(v === true)} />
                      Internal note (only support sees it; no email is sent)
                    </label>
                    {msg && <p className={`text-sm ${msg.type === "error" ? "text-red-600" : "text-emerald-700"}`}>{msg.text}</p>}
                    <Button type="submit" disabled={saving || !changed}>
                      {saving ? "Saving..." : "Save"}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}
