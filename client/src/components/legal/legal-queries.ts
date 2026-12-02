import { legalApi } from "@/lib/api";
import { fetchJson } from "@/lib/fetch-json";
import { USER_DOCUMENT_TYPES, type LegalDocument } from "@/lib/legal";
import { useQuery } from "@tanstack/react-query";

export const LEGAL_STATUS_KEY = ["legal", "status"];

/** Current documents (public: works before sign-in). Shared by Create School, Register, Set New Password and the terms screens. */
export function useCurrentLegalDocuments() {
  return useQuery({
    queryKey: ["legal", "documents"],
    queryFn: () => fetchJson<LegalDocument[]>(legalApi.current()),
    staleTime: 10 * 60 * 1000,
  });
}

/**
 * The user-level documents (Acceptable Use Policy, Privacy Policy) currently published.
 * `required` is false while none are published, so forms can skip the checkbox.
 */
export function useUserLegalDocuments() {
  const docs = useCurrentLegalDocuments();
  const userDocs = (docs.data ?? []).filter((d) => USER_DOCUMENT_TYPES.includes(d.type));
  return { documents: userDocs, required: userDocs.length > 0, isLoading: docs.isLoading };
}
