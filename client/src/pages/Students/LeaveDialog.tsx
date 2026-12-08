import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { LEAVE_REASON_LABELS, studentsApi, type LeaveReason } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";

const today = () => new Date().toISOString().slice(0, 10);

/** Record that a student left the school (transfer, drop-out, expulsion). Their history is kept. */
export function LeaveDialog({
  schoolId,
  student,
  className,
  joinedOn,
  onClose,
  onDone,
}: {
  schoolId: string;
  student: { id: string; first_name: string; last_name: string };
  className: string;
  /** Start of their current placement: they can't have left before it */
  joinedOn: string;
  onClose: () => void;
  onDone: () => void | Promise<void>;
}) {
  const { toast } = useToast();
  const [date, setDate] = useState(today());
  const [reason, setReason] = useState<LeaveReason | "">("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  // If their class hasn't started yet (e.g. promoted for next year), they can leave any time before it
  const notStartedYet = joinedOn.slice(0, 10) > today();
  const minDate = notStartedYet ? undefined : joinedOn.slice(0, 10);
  const dateProblem = !date ? "Choose a date" : minDate && date < minDate ? `They joined ${className} on ${minDate}.` : null;

  const save = async () => {
    if (!reason || dateProblem) return;
    setSaving(true);
    const res = await studentsApi.markAsLeft(schoolId, student.id, {
      date: new Date(`${date}T00:00:00Z`).toISOString(),
      reason,
      ...(note.trim() ? { note: note.trim() } : {}),
    });
    setSaving(false);
    if (!res.ok) {
      toast({ title: "Couldn't record this", description: await errorMessage(res, "Please try again."), variant: "destructive" });
      return;
    }
    toast({ title: `${student.first_name} marked as left`, description: "Their history and results are kept." });
    await onDone();
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mark as left the school</DialogTitle>
          <DialogDescription>
            {notStartedYet
              ? `${student.first_name} ${student.last_name} leaves before starting ${className}.`
              : `${student.first_name} ${student.last_name} leaves ${className}.`}{" "}
            They come off current class lists and new invoices; their results, fees and class history are kept.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="lv-reason">Reason</Label>
            <Select value={reason} onValueChange={(v) => setReason(v as LeaveReason)}>
              <SelectTrigger id="lv-reason">
                <SelectValue placeholder="Choose…" />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(LEAVE_REASON_LABELS) as LeaveReason[]).map((r) => (
                  <SelectItem key={r} value={r}>
                    {LEAVE_REASON_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lv-date">Left on</Label>
            <Input id="lv-date" type="date" value={date} min={minDate} max={today()} onChange={(e) => setDate(e.target.value)} />
            {dateProblem && date ? <p className="text-xs text-red-600">{dateProblem}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lv-note">
              Note <span className="font-normal text-slate-400">(optional)</span>
            </Label>
            <Input id="lv-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. new school's name" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={save} disabled={saving || !reason || !!dateProblem}>
            {saving ? "Saving…" : "Mark as left"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
