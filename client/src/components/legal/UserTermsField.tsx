import { Checkbox } from "@/components/ui/checkbox";
import type { LegalDocument } from "@/lib/legal";
import { DocumentLink } from "./SchoolTermsFields";

/**
 * "I accept the Acceptable Use Policy and have read the Privacy Policy", with links to both.
 * Used on Register, Set New Password (invited staff) and the "Before you continue" screen.
 */
export function UserTermsField({
  documents,
  checked,
  onChange,
  disabled,
}: {
  /** The current user-level documents (see useUserLegalDocuments) */
  documents: LegalDocument[];
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const aup = documents.find((d) => d.type === "ACCEPTABLE_USE");
  const privacy = documents.find((d) => d.type === "PRIVACY_POLICY");
  const changes = documents.filter((d) => d.change_summary);

  return (
    <div className="space-y-2">
      {changes.map((d) => (
        <p key={d.id} className="text-sm text-slate-600">
          <span className="font-medium">What changed in the {d.title}:</span> {d.change_summary}
        </p>
      ))}
      <label className="flex items-start gap-2 text-sm text-slate-700">
        <Checkbox className="mt-0.5" checked={checked} onCheckedChange={(v) => onChange(v === true)} disabled={disabled} />
        <span>
          I accept the {aup ? <DocumentLink doc={aup} /> : "Acceptable Use Policy"}
          {privacy && (
            <>
              {" "}
              and have read the <DocumentLink doc={privacy} />
            </>
          )}
          .
        </span>
      </label>
    </div>
  );
}
