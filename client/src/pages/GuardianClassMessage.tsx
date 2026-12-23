import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Send, Users } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useStructure, useStructureLoading } from "@/context/StructureContext";
import { useToast } from "@/hooks/use-toast";
import { guardiansApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { groupForPicking } from "@/lib/streams";

type Mode = "primary" | "all";

interface Preview {
  className: string;
  studentCount: number;
  recipients: { guardianId: string; name: string; email: string; students: { id: string; name: string }[] }[];
  unreached: { studentId: string; name: string; reason: string }[];
}

interface SendResult {
  className: string;
  sent: number;
  failed: { guardianId: string; name: string; email: string }[];
  unreached: Preview["unreached"];
}

/**
 * Email the guardians of everyone in a class (or one stream): each student's primary guardian, or
 * all their guardians. Shows who it reaches and who it can't before sending.
 */
export function ClassMessageForm({ schoolId, categories }: { schoolId: string; categories: string[] }) {
  const { structure, structureSchoolId, fetchStructure } = useStructure();
  const { toast } = useToast();
  useEffect(() => {
    if (schoolId && structureSchoolId !== schoolId) void fetchStructure(schoolId);
  }, [schoolId, structureSchoolId, fetchStructure]);

  // A class with streams can be messaged as a whole, or one stream at a time
  const groups = useMemo(() => groupForPicking(((structure?.definitionsOptions ?? []) as any[]).filter((c) => !c.is_archived)), [structure]);
  const structureLoading = useStructureLoading(schoolId);

  const [classId, setClassId] = useState("");
  const [mode, setMode] = useState<Mode>("primary");
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [result, setResult] = useState<SendResult | null>(null);

  const preview = useQuery({
    queryKey: ["class-message-preview", schoolId, classId, mode],
    enabled: !!schoolId && !!classId,
    queryFn: async (): Promise<Preview> => {
      const res = await guardiansApi.classMessagePreview(schoolId, classId, mode);
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't work out who this reaches."));
      return res.json();
    },
  });
  const reach = preview.data?.recipients.length ?? 0;
  const canSend = !!classId && reach > 0 && subject.trim() && message.trim() && !sending;

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setSendError(null);
    try {
      const res = await guardiansApi.sendClassMessage(schoolId, { classId, mode, subject: subject.trim(), message, category: category || undefined });
      if (!res.ok) {
        setSendError(await errorMessage(res, "Couldn't send the message. Please try again."));
        return;
      }
      const r: SendResult = await res.json();
      setResult(r);
      setSubject("");
      setMessage("");
      setCategory("");
      toast({ title: `Sent to ${r.sent} guardian${r.sent === 1 ? "" : "s"} in ${r.className}` });
    } catch (e) {
      setSendError((e as Error).message || "Couldn't send the message. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      {/* Who */}
      <div className="flex flex-col gap-4">
        <div className="space-y-2">
          <Label>Class *</Label>
          <Select value={classId} onValueChange={(v) => { setClassId(v); setResult(null); }}>
            <SelectTrigger loading={structureLoading}>
              <SelectValue placeholder="Choose a class" />
            </SelectTrigger>
            <SelectContent>
              {groups.map((g) =>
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
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Send to</Label>
          <RadioGroup value={mode} onValueChange={(v) => setMode(v as Mode)} className="gap-2">
            <label className="flex items-center gap-2 text-sm">
              <RadioGroupItem value="primary" /> Each student's primary guardian
            </label>
            <label className="flex items-center gap-2 text-sm">
              <RadioGroupItem value="all" /> All guardians of each student
            </label>
          </RadioGroup>
          <p className="text-xs text-muted-foreground">A guardian with several children in the class gets one email.</p>
        </div>

        {classId && (
          preview.isLoading ? (
            <div className="space-y-2" aria-busy="true" aria-label="Working out who this reaches">
              <Skeleton className="h-5 w-64" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : preview.error ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{(preview.error as Error).message}</AlertDescription>
            </Alert>
          ) : preview.data ? (
            <div className="space-y-3 rounded-lg border p-4 text-sm">
              <p className="flex items-center gap-2 font-medium">
                <Users className="h-4 w-4 text-muted-foreground" />
                {reach
                  ? `Emails ${reach} guardian${reach === 1 ? "" : "s"} for ${preview.data.studentCount - preview.data.unreached.length} of ${preview.data.studentCount} students in ${preview.data.className}`
                  : `Nobody in ${preview.data.className} can be reached by email yet`}
              </p>
              {preview.data.unreached.length > 0 && (
                <details>
                  <summary className="cursor-pointer text-amber-700">
                    {preview.data.unreached.length} student{preview.data.unreached.length === 1 ? "" : "s"} won't be reached
                  </summary>
                  <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto">
                    {preview.data.unreached.map((u) => (
                      <li key={u.studentId} className="flex justify-between gap-3">
                        <span>{u.name}</span>
                        <span className="text-muted-foreground">{u.reason}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-muted-foreground">Add guardians and emails from each student's details, or set a primary guardian in the Guardians List.</p>
                </details>
              )}
            </div>
          ) : null
        )}

        {result && (
          <Alert>
            <CheckCircle2 className="h-4 w-4" />
            <AlertDescription>
              Sent to {result.sent} guardian{result.sent === 1 ? "" : "s"} in {result.className}.
              {result.failed.length > 0 && ` ${result.failed.length} couldn't be delivered: ${result.failed.map((f) => `${f.name} (${f.email})`).join(", ")}.`}
              {result.unreached.length > 0 && ` ${result.unreached.length} student${result.unreached.length === 1 ? " was" : "s were"} not reached.`} Each message is in that guardian's message history.
            </AlertDescription>
          </Alert>
        )}
      </div>

      {/* What */}
      <div className="flex flex-col gap-4">
        <div className="space-y-2">
          <Label htmlFor="classSubject">Subject *</Label>
          <Input id="classSubject" value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Visiting day on Saturday" />
        </div>
        <div className="space-y-2">
          <Label>Category</Label>
          <Select value={category || "none"} onValueChange={(v) => setCategory(v === "none" ? "" : v)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No category</SelectItem>
              {categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-1 flex-col space-y-2">
          <Label htmlFor="classMessage">Message *</Label>
          <Textarea id="classMessage" value={message} maxLength={5000} rows={6} className="min-h-[120px] flex-1" onChange={(e) => setMessage(e.target.value)} />
        </div>
      </div>

      <div className="flex flex-col gap-2 md:col-span-2">
        {sendError && <div className="text-xs text-red-500">{sendError}</div>}
        <Button onClick={send} disabled={!canSend} className="w-full">
          <Send className="mr-2 h-4 w-4" />
          {sending ? "Sending…" : reach ? `Send to ${reach} guardian${reach === 1 ? "" : "s"}` : "Send"}
        </Button>
      </div>
    </div>
  );
}
