/** Shapes from the backend's /legal endpoints (atom-school-management, terms plan Phase 2). */
export type LegalDocumentType = "TERMS_OF_SERVICE" | "DPA" | "PRIVACY_POLICY" | "ACCEPTABLE_USE";

export interface LegalDocument {
  id: string;
  type: LegalDocumentType;
  version: string;
  title: string;
  content: string;
  change_summary: string | null;
  subprocessors: string[];
}

export interface Outstanding {
  type: LegalDocumentType;
  documentId: string;
  version: string;
  title: string;
  changeSummary: string | null;
  deadline: string | null;
}

export interface PartyStatus {
  outstanding: Outstanding[];
  notices: { type: LegalDocumentType; version: string; title: string; changeSummary: string | null }[];
  blocked: boolean;
  deadline: string | null;
}

export interface LegalStatus {
  school: (PartyStatus & { schoolId: string; schoolName: string }) | null;
  user: PartyStatus | null;
  canAcceptForSchool: boolean;
  blocked: boolean;
}

/** Accepted for the school by its admin. */
export const SCHOOL_DOCUMENT_TYPES: LegalDocumentType[] = ["TERMS_OF_SERVICE", "DPA"];

/** Accepted by each staff user for themselves. */
export const USER_DOCUMENT_TYPES: LegalDocumentType[] = ["ACCEPTABLE_USE", "PRIVACY_POLICY"];

export interface SchoolTermsValue {
  signatoryName: string;
  signatoryTitle: string;
  confirmedAuthority: boolean;
  acceptsDocuments: boolean;
}

export const EMPTY_SCHOOL_TERMS: SchoolTermsValue = {
  signatoryName: "",
  signatoryTitle: "",
  confirmedAuthority: false,
  acceptsDocuments: false,
};

/** Create School / Review and accept can only be submitted when this is true. */
export const schoolTermsComplete = (v: SchoolTermsValue) =>
  v.signatoryName.trim().length >= 2 && v.signatoryTitle.trim().length >= 2 && v.confirmedAuthority && v.acceptsDocuments;

/** Days until a deadline (rounded up); negative once it has passed. */
export function daysUntil(deadline: string | Date, now = new Date()) {
  return Math.ceil((new Date(deadline).getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
}

/** The body of a TERMS_NOT_ACCEPTED error, if `payload` is one. */
export function termsBlock(payload: unknown): { school: boolean; user: boolean; canAcceptForSchool: boolean } | null {
  const e = (payload as { error?: { reason?: string; details?: Record<string, boolean> } })?.error;
  if (e?.reason !== "TERMS_NOT_ACCEPTED") return null;
  return { school: !!e.details?.school, user: !!e.details?.user, canAcceptForSchool: !!e.details?.canAcceptForSchool };
}
