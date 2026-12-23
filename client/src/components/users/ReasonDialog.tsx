import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { FormEvent, useEffect, useState } from "react";

/** Asks support for a reason (and optionally the ticket number) before deleting or restoring. */
export function ReasonDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive,
  withTicket,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  withTicket?: boolean;
  onCancel: () => void;
  onConfirm: (data: { reason: string; ticketNumber?: number }) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [ticket, setTicket] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setReason("");
      setTicket("");
      setError(null);
    }
  }, [open]);

  // A failure thrown by onConfirm is shown here: the page's own notice is hidden behind the dialog
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const n = parseInt(ticket.replace(/\D/g, ""), 10);
      await onConfirm({ reason: reason.trim(), ...(n > 0 ? { ticketNumber: n } : {}) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onCancel()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            <Label htmlFor="reason-text">Reason</Label>
            <Textarea
              id="reason-text"
              required
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Requested by the school's director"
            />
          </div>
          {withTicket && (
            <div className="space-y-1">
              <Label htmlFor="reason-ticket">Ticket number (optional)</Label>
              <Input id="reason-ticket" value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="e.g. 1042" />
            </div>
          )}
          {error && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={busy || !reason.trim()}
              className={destructive ? "bg-red-600 hover:bg-red-700" : undefined}
            >
              {busy ? "Working..." : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
