import { useCallback, useEffect, useMemo } from "react";
import { useStructure } from "@/context/StructureContext";
import { currentTermOf, currentYearOf, sortYears, termsOfYear, validTermId, validYearId, type TermLike, type YearLike } from "@/lib/academic-years";

const NONE: any[] = [];

/**
 * The one place dropdowns get academic years and terms from: the school structure in the store.
 * Loads it if it isn't loaded for this school yet. Years come newest first.
 */
export function useSchoolYears<Y extends YearLike = YearLike & Record<string, any>, T extends TermLike = TermLike & Record<string, any>>(schoolId?: string | null) {
  const { structure, structureSchoolId, fetchStructure, isLoading, error } = useStructure();

  useEffect(() => {
    if (schoolId && structureSchoolId !== schoolId) void fetchStructure(schoolId);
  }, [fetchStructure, schoolId, structureSchoolId]);

  const ready = !!schoolId && structureSchoolId === schoolId;
  const rawYears = (ready ? structure?.years : undefined) ?? NONE;
  const rawTerms = (ready ? structure?.terms : undefined) ?? NONE;

  const years = useMemo(() => sortYears(rawYears as Y[]), [rawYears]);
  const currentYear = useMemo(() => currentYearOf(years), [years]);

  const termsFor = useCallback((yearId?: string | null) => termsOfYear(rawTerms as T[], years.find((y) => y.id === yearId)), [rawTerms, years]);
  const currentTermFor = useCallback((yearId?: string | null) => currentTermOf(termsFor(yearId)), [termsFor]);
  /** A year id that belongs to this school: the one given, or else the current year. */
  const pickYear = useCallback((id?: string | null) => validYearId(years, id), [years]);
  /** A term id that belongs to the year: the one given, or else the current term. */
  const pickTerm = useCallback((yearId?: string | null, id?: string | null) => validTermId(termsFor(yearId), id), [termsFor]);

  return {
    years,
    currentYear,
    currentYearId: currentYear?.id ?? "",
    termsFor,
    currentTermFor,
    pickYear,
    pickTerm,
    /** True once this school's structure is loaded (years may still be empty). */
    ready,
    /** Still loading (not after a failed load, so dropdowns never spin forever) */
    isLoading: !ready && (isLoading || (!!schoolId && !error)),
  };
}

/**
 * Keeps a page's year (and term) choice valid: fills in the current year/term when nothing is chosen,
 * and replaces a choice that isn't this school's (e.g. after switching school) or this year's.
 * Leave out `term`/`setTerm` on pages without a term.
 */
export function useDefaultYearTerm(
  sy: Pick<ReturnType<typeof useSchoolYears>, "ready" | "pickYear" | "pickTerm">,
  year: string | null | undefined,
  setYear: (id: string) => void,
  term?: string | null,
  setTerm?: (id: string) => void,
) {
  const { ready, pickYear, pickTerm } = sy;
  useEffect(() => {
    if (!ready) return;
    const y = pickYear(year);
    if (y !== (year ?? "")) { setYear(y); return; }
    if (setTerm && y) {
      const t = pickTerm(y, term);
      if (t !== (term ?? "")) setTerm(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pickYear, pickTerm, year, term]);
}
