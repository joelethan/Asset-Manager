import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTenant } from "@/context/TenantContext";
import { legalApi, TERMS_REQUIRED_EVENT } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";
import { fetchJson } from "@/lib/fetch-json";
import {
  daysUntil,
  EMPTY_SCHOOL_TERMS,
  SCHOOL_DOCUMENT_TYPES,
  schoolTermsComplete,
  type LegalDocument,
  type LegalStatus,
  type SchoolTermsValue,
} from "@/lib/legal";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileCheck2, Loader2 } from "lucide-react";
import { ReactNode, useEffect, useState } from "react";
import { SchoolTermsFields } from "./SchoolTermsFields";

export const LEGAL_STATUS_KEY = ["legal", "status"];

/** Current documents (public). Shared by Create School and the review screen. */
export function useCurrentLegalDocuments() {
  return useQuery({
    queryKey: ["legal", "documents"],
    queryFn: () => fetchJson<LegalDocument[]>(legalApi.current()),
    staleTime: 10 * 60 * 1000,
  });
}

/**
 * Wraps the page content. While the school has terms to accept in its grace period, School
 * Admins see a banner; after the deadline the page is replaced by "Review and accept" (admins)
 * or a message (teachers, bursars). Nothing shows while no terms are published.
 */
export function TermsGate({ children }: { children: ReactNode }) {
  const { selectedTenant } = useTenant();
  const status = useQuery({
    queryKey: [...LEGAL_STATUS_KEY, selectedTenant?.id ?? null],
    queryFn: () => fetchJson<LegalStatus>(legalApi.status()),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const [reviewing, setReviewing] = useState(false);
  const qc = useQueryClient();
  useEffect(() => {
    const refresh = () => qc.invalidateQueries({ queryKey: LEGAL_STATUS_KEY });
    window.addEventListener(TERMS_REQUIRED_EVENT, refresh);
    return () => window.removeEventListener(TERMS_REQUIRED_EVENT, refresh);
  }, [qc]);

  const s = status.data;
  const school = s?.school;
  if (!school || school.outstanding.length === 0) return <>{children}</>;

  if (school.blocked) {
    return s.canAcceptForSchool ? (
      <ReviewAndAccept status={s} />
    ) : (
      <Card className="mx-auto max-w-xl">
        <CardHeader>
          <CardTitle>Your school needs to accept Atom's terms</CardTitle>
          <CardDescription>
            A School Admin of {school.schoolName} needs to review and accept Atom's updated terms before you can continue.
            Your school's data is safe. Please ask your School Admin.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <>
      {s.canAcceptForSchool && school.deadline && (
        <Alert className="border-amber-200 bg-amber-50 print:hidden">
          <FileCheck2 className="h-4 w-4" />
          <AlertTitle>Please review and accept Atom's terms by {new Date(school.deadline).toLocaleDateString()}</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {school.outstanding.map((o) => o.title).join(" and ")} for {school.schoolName}.{" "}
              {daysUntil(school.deadline) <= 7 ? `${Math.max(daysUntil(school.deadline), 0)} days left. ` : ""}
              Everything keeps working until then.
            </span>
            <Button size="sm" onClick={() => setReviewing(true)}>
              Review and accept
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {children}
      <Dialog open={reviewing} onOpenChange={setReviewing}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Review and accept Atom's terms</DialogTitle>
            <DialogDescription>For {school.schoolName}</DialogDescription>
          </DialogHeader>
          <AcceptForm status={s} onDone={() => setReviewing(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Full-page version, shown once the deadline has passed. */
function ReviewAndAccept({ status }: { status: LegalStatus }) {
  return (
    <Card className="mx-auto max-w-4xl">
      <CardHeader>
        <CardTitle>Review and accept Atom's terms</CardTitle>
        <CardDescription>
          {status.school!.schoolName} needs to accept Atom's updated terms to keep using Atom. Your data is safe and nothing
          has been deleted.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AcceptForm status={status} />
      </CardContent>
    </Card>
  );
}

function AcceptForm({ status, onDone }: { status: LegalStatus; onDone?: () => void }) {
  const qc = useQueryClient();
  const docs = useCurrentLegalDocuments();
  const [value, setValue] = useState<SchoolTermsValue>(EMPTY_SCHOOL_TERMS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ids = new Set(status.school!.outstanding.map((o) => o.documentId));
  const schoolDocs = (docs.data ?? []).filter((d) => SCHOOL_DOCUMENT_TYPES.includes(d.type));
  const toAccept = schoolDocs.filter((d) => ids.has(d.id));
  const privacy = docs.data?.find((d) => d.type === "PRIVACY_POLICY");

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await legalApi.acceptForSchool({
        // Accept every current school document, so the school is fully up to date
        documentIds: schoolDocs.map((d) => d.id),
        signatoryName: value.signatoryName.trim(),
        signatoryTitle: value.signatoryTitle.trim(),
        confirmedAuthority: value.confirmedAuthority,
      });
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't save your acceptance."));
      await qc.invalidateQueries({ queryKey: LEGAL_STATUS_KEY });
      // Anything that failed while blocked can load now
      qc.invalidateQueries();
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save your acceptance.");
    } finally {
      setSaving(false);
    }
  };

  if (docs.isLoading) return <div className="h-40 animate-pulse rounded bg-slate-100" />;
  if (!toAccept.length) return <p className="text-sm text-red-600">Couldn't load the terms. Please reload the page.</p>;

  return (
    <div className="space-y-4">
      <SchoolTermsFields
        schoolName={status.school!.schoolName}
        documents={schoolDocs}
        privacyPolicy={privacy}
        value={value}
        onChange={setValue}
        disabled={saving}
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button className="w-full" onClick={submit} disabled={saving || !schoolTermsComplete(value)}>
        {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Accept for {status.school!.schoolName}
      </Button>
    </div>
  );
}
