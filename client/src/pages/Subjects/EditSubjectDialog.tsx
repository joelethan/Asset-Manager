import { useState } from "react";
import { AlertCircle, Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { subjectsApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";

export const PAPER_TYPES = [
  { value: "WRITTEN", label: "Written" },
  { value: "PRACTICAL", label: "Practical" },
  { value: "ORAL", label: "Oral" },
  { value: "COURSEWORK", label: "Coursework" },
  { value: "PROJECT", label: "Project" },
  { value: "PERFORMANCE", label: "Performance" },
];
const typeLabel = (t: string) => PAPER_TYPES.find((x) => x.value === t)?.label ?? t;

interface Paper {
  id: string;
  name: string;
  code?: string | null;
  type: string;
}
export interface EditableSubject {
  id: string;
  name: string;
  code?: string | null;
  description?: string | null;
  level?: string | null;
  components?: Paper[];
}

/**
 * Edit a subject: its details (saved with Save) and its papers. Each paper change is saved on its
 * own straight away, and a problem shows on that paper's row (e.g. a paper that already has
 * assessments can't be removed).
 */
export function EditSubjectDialog({
  schoolId,
  subject,
  onClose,
  onChanged,
}: {
  schoolId: string;
  subject: EditableSubject;
  onClose: () => void;
  /** Something was saved: reload the subjects */
  onChanged: () => void | Promise<unknown>;
}) {
  const [details, setDetails] = useState({
    name: subject.name ?? "",
    code: subject.code ?? "",
    description: subject.description ?? "",
    level: subject.level ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const [papers, setPapers] = useState<Paper[]>(subject.components ?? []);
  /** The paper being renamed, with its draft values */
  const [editing, setEditing] = useState<Paper | null>(null);
  /** Which paper is saving / removing, and any problem per paper */
  const [busyPaper, setBusyPaper] = useState<string | null>(null);
  const [paperError, setPaperError] = useState<{ id: string; text: string } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  const [newPaper, setNewPaper] = useState({ name: "", code: "", type: "WRITTEN" });
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const changedDetails =
    details.name.trim() !== (subject.name ?? "") ||
    details.code.trim() !== (subject.code ?? "") ||
    details.description.trim() !== (subject.description ?? "") ||
    details.level !== (subject.level ?? "");

  const run = async (fn: () => Promise<Response>, fallback: string): Promise<string | null> => {
    try {
      const res = await fn();
      return res.ok ? null : await errorMessage(res, fallback);
    } catch {
      return "Couldn't reach the server. Check your connection and try again.";
    }
  };

  const saveDetails = async () => {
    if (!details.name.trim()) return setDetailsError("Give the subject a name.");
    setSaving(true);
    setDetailsError(null);
    const err = await run(
      () =>
        subjectsApi.update(schoolId, subject.id, {
          name: details.name.trim(),
          code: details.code.trim(),
          description: details.description.trim(),
          level: details.level,
        }),
      "Couldn't save the subject. Please try again.",
    );
    setSaving(false);
    if (err) return setDetailsError(err);
    await onChanged();
    onClose();
  };

  const savePaper = async () => {
    if (!editing) return;
    if (!editing.name.trim()) return setPaperError({ id: editing.id, text: "Give the paper a name." });
    setBusyPaper(editing.id);
    setPaperError(null);
    const err = await run(
      () => subjectsApi.updatePaper(schoolId, subject.id, editing.id, { name: editing.name.trim(), code: editing.code?.trim() ?? "", type: editing.type }),
      "Couldn't save the paper.",
    );
    setBusyPaper(null);
    if (err) return setPaperError({ id: editing.id, text: err });
    setPapers((ps) => ps.map((p) => (p.id === editing.id ? { ...editing, name: editing.name.trim() } : p)));
    setEditing(null);
    void onChanged();
  };

  const removePaper = async (paper: Paper) => {
    setBusyPaper(paper.id);
    setPaperError(null);
    const err = await run(() => subjectsApi.removePaper(schoolId, subject.id, paper.id), "Couldn't remove the paper.");
    setBusyPaper(null);
    setConfirmRemove(null);
    if (err) return setPaperError({ id: paper.id, text: err });
    setPapers((ps) => ps.filter((p) => p.id !== paper.id));
    void onChanged();
  };

  const addPaper = async () => {
    if (!newPaper.name.trim()) return setAddError("Give the paper a name, e.g. Paper 2 or Practical.");
    setAdding(true);
    setAddError(null);
    try {
      const res = await subjectsApi.addPaper(schoolId, subject.id, {
        name: newPaper.name.trim(),
        ...(newPaper.code.trim() ? { code: newPaper.code.trim() } : {}),
        type: newPaper.type,
      });
      if (!res.ok) return setAddError(await errorMessage(res, "Couldn't add the paper."));
      const created = await res.json();
      setPapers((ps) => [...ps, created]);
      setNewPaper({ name: "", code: "", type: newPaper.type });
      void onChanged();
    } catch {
      setAddError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setAdding(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit {subject.name}</DialogTitle>
          <DialogDescription>Change the subject's details, and add, rename or remove its papers.</DialogDescription>
        </DialogHeader>

        <section className="space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Details</h4>
          {detailsError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{detailsError}</AlertDescription>
            </Alert>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="es-name">Name</Label>
              <Input id="es-name" value={details.name} onChange={(e) => setDetails({ ...details, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="es-code">Code <span className="font-normal text-slate-400">(optional)</span></Label>
              <Input id="es-code" value={details.code} onChange={(e) => setDetails({ ...details, code: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="es-level">Level</Label>
              <Select value={details.level} onValueChange={(v) => setDetails({ ...details, level: v })}>
                <SelectTrigger id="es-level"><SelectValue placeholder="Choose…" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="O-Level">O-Level</SelectItem>
                  <SelectItem value="A-Level">A-Level</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="es-desc">Description <span className="font-normal text-slate-400">(optional)</span></Label>
              <Input id="es-desc" value={details.description} onChange={(e) => setDetails({ ...details, description: e.target.value })} />
            </div>
          </div>
        </section>

        <section className="space-y-3 border-t pt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Papers</h4>
          <p className="text-xs text-slate-500">Paper changes save straight away. A paper with assessments can't be removed.</p>
          <ul className="divide-y rounded-md border">
            {papers.map((p) => {
              const isEditing = editing?.id === p.id;
              const busy = busyPaper === p.id;
              return (
                <li key={p.id} className="space-y-2 px-3 py-2">
                  {isEditing ? (
                    <div className="grid gap-2 sm:grid-cols-[1fr,7rem,9rem,auto]">
                      <Input aria-label="Paper name" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} autoFocus />
                      <Input aria-label="Paper code" placeholder="Code" value={editing.code ?? ""} onChange={(e) => setEditing({ ...editing, code: e.target.value })} />
                      <Select value={editing.type} onValueChange={(v) => setEditing({ ...editing, type: v })}>
                        <SelectTrigger aria-label="Paper type"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {PAPER_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <div className="flex gap-1">
                        <Button size="icon" variant="ghost" aria-label="Save paper" onClick={savePaper} disabled={busy}>
                          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4 text-emerald-600" />}
                        </Button>
                        <Button size="icon" variant="ghost" aria-label="Cancel" onClick={() => { setEditing(null); setPaperError(null); }} disabled={busy}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1 text-sm">
                        <span className="font-medium text-slate-900">{p.name}</span>
                        {p.code && <span className="ml-1.5 text-slate-500">({p.code})</span>}
                        <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{typeLabel(p.type)}</span>
                      </div>
                      {confirmRemove === p.id ? (
                        <div className="flex items-center gap-1.5 text-sm">
                          <span className="text-slate-600">Remove?</span>
                          <Button size="sm" variant="destructive" onClick={() => removePaper(p)} disabled={busy}>
                            {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />} Remove
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(null)} disabled={busy}>Keep</Button>
                        </div>
                      ) : (
                        <>
                          <Button size="icon" variant="ghost" aria-label={`Rename ${p.name}`} onClick={() => { setPaperError(null); setEditing({ ...p }); }}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            aria-label={`Remove ${p.name}`}
                            onClick={() => { setPaperError(null); setConfirmRemove(p.id); }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                  {paperError?.id === p.id && <p className="text-sm text-red-600">{paperError.text}</p>}
                </li>
              );
            })}
            {papers.length === 0 && <li className="px-3 py-3 text-sm text-slate-500">No papers yet. Add one below.</li>}
          </ul>

          <div className="space-y-2 rounded-md bg-slate-50 p-3">
            <Label className="text-sm">Add a paper</Label>
            <div className="grid gap-2 sm:grid-cols-[1fr,7rem,9rem,auto]">
              <Input
                aria-label="New paper name"
                placeholder="e.g. Paper 2"
                value={newPaper.name}
                onChange={(e) => setNewPaper({ ...newPaper, name: e.target.value })}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void addPaper(); } }}
              />
              <Input aria-label="New paper code" placeholder="Code" value={newPaper.code} onChange={(e) => setNewPaper({ ...newPaper, code: e.target.value })} />
              <Select value={newPaper.type} onValueChange={(v) => setNewPaper({ ...newPaper, type: v })}>
                <SelectTrigger aria-label="New paper type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PAPER_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button onClick={addPaper} disabled={adding}>
                {adding ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Plus className="mr-1.5 h-4 w-4" />} Add
              </Button>
            </div>
            {addError && <p className="text-sm text-red-600">{addError}</p>}
          </div>
        </section>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>{changedDetails ? "Cancel" : "Close"}</Button>
          <Button onClick={saveDetails} disabled={saving || !changedDetails}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save details
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
