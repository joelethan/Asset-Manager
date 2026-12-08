import { ChatMarkdown } from "@/components/chat/ChatMarkdown";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { LegalDocument, SchoolTermsValue } from "@/lib/legal";
import { FileText } from "lucide-react";
import { useState } from "react";

/** Opens a document's full text in a dialog. */
export function DocumentLink({ doc }: { doc: LegalDocument }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-primary hover:underline">
        <FileText className="h-3.5 w-3.5" />
        {doc.title}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-6xl">
          <DialogHeader>
            <DialogTitle>
              {doc.title} <span className="text-sm font-normal text-slate-500">version {doc.version}</span>
            </DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[70vh] pr-4">
            <div className="text-sm leading-relaxed text-slate-700">
              <ChatMarkdown text={doc.content} />
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Signatory, authority and acceptance for the school's documents (Terms of Service + DPA).
 * Used on Create School and on the "Review and accept" screen.
 */
export function SchoolTermsFields({
  schoolName,
  documents,
  privacyPolicy,
  value,
  onChange,
  disabled,
}: {
  schoolName: string;
  /** The current Terms of Service and DPA */
  documents: LegalDocument[];
  privacyPolicy?: LegalDocument;
  value: SchoolTermsValue;
  onChange: (v: SchoolTermsValue) => void;
  disabled?: boolean;
}) {
  const set = (patch: Partial<SchoolTermsValue>) => onChange({ ...value, ...patch });
  const school = schoolName.trim() || "this school";
  const changes = documents.filter((d) => d.change_summary);

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
      <div className="space-y-1">
        <p className="font-medium text-slate-900">Atom's terms</p>
        <p className="text-sm text-slate-600">
          Please read{" "}
          {documents.map((d, i) => (
            <span key={d.id}>
              {i > 0 && (i === documents.length - 1 ? " and " : ", ")}
              <DocumentLink doc={d} />
            </span>
          ))}
          {privacyPolicy && (
            <>
              , and our <DocumentLink doc={privacyPolicy} />
            </>
          )}
          . The Data Processing Agreement lists the providers that process your school's data, including Anthropic for the
          Ask Atom assistant.
        </p>
        {changes.map((d) => (
          <p key={d.id} className="text-sm text-slate-600">
            <span className="font-medium">What changed in the {d.title}:</span> {d.change_summary}
          </p>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="signatoryName">Your full name</Label>
          <Input
            id="signatoryName"
            value={value.signatoryName}
            onChange={(e) => set({ signatoryName: e.target.value })}
            maxLength={120}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="signatoryTitle">Your title</Label>
          <Input
            id="signatoryTitle"
            placeholder="e.g. Director, Head Teacher"
            value={value.signatoryTitle}
            onChange={(e) => set({ signatoryTitle: e.target.value })}
            maxLength={80}
            disabled={disabled}
          />
        </div>
      </div>

      <label className="flex items-start gap-2 text-sm text-slate-700">
        <Checkbox
          className="mt-0.5"
          checked={value.confirmedAuthority}
          onCheckedChange={(v) => set({ confirmedAuthority: v === true })}
          disabled={disabled}
        />
        <span>I am authorised to accept these terms on behalf of {school}.</span>
      </label>
      <label className="flex items-start gap-2 text-sm text-slate-700">
        <Checkbox
          className="mt-0.5"
          checked={value.acceptsDocuments}
          onCheckedChange={(v) => set({ acceptsDocuments: v === true })}
          disabled={disabled}
        />
        <span>I have read and accept the {documents.map((d) => d.title).join(" and ")}.</span>
      </label>
    </div>
  );
}
