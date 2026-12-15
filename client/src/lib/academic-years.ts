/** Academic year & term rules shared by every year/term dropdown. Pure: no React, no API. */

export interface YearLike {
  id: string;
  name?: string | null;
  status?: string | null;
  start_date?: string | Date | null;
  end_date?: string | Date | null;
  term_template_id?: string | null;
  /** This year's terms with their dates (from the school structure). */
  terms?: readonly TermLike[] | null;
}
export interface TermLike {
  id: string;
  name?: string | null;
  ordinal?: number | null;
  term_template_id?: string | null;
  start_date?: string | Date | null;
  end_date?: string | Date | null;
}

const time = (d: YearLike["start_date"]) => (d ? +new Date(d) : NaN);
export const isActiveYear = (y: Pick<YearLike, "status">) => String(y.status ?? "").trim().toLowerCase() === "active";

/** Newest first (by start date, then name). */
export function sortYears<T extends YearLike>(years: readonly T[]): T[] {
  return [...years].sort((a, b) => (time(b.start_date) || 0) - (time(a.start_date) || 0) || String(b.name ?? "").localeCompare(String(a.name ?? "")));
}

/** The school's current year: marked Active, else the one running today, else the latest. */
export function currentYearOf<T extends YearLike>(years: readonly T[], now = new Date()): T | undefined {
  if (!years.length) return undefined;
  const t = +now;
  return (
    years.find(isActiveYear) ??
    years.find((y) => time(y.start_date) <= t && t <= time(y.end_date)) ??
    sortYears(years)[0]
  );
}

/** The given year id if it is one of these years, otherwise the current year's id ("" when there are none). */
export function validYearId(years: readonly YearLike[], id: string | null | undefined, now = new Date()): string {
  if (id && years.some((y) => y.id === id)) return id;
  return currentYearOf(years, now)?.id ?? "";
}

/** The terms of a year, in order, with that year's dates when the year carries them. */
export function termsOfYear<T extends TermLike>(terms: readonly T[], year: YearLike | undefined): T[] {
  if (!year) return [];
  if (year.terms?.length) return [...(year.terms as T[])].sort((a, b) => (a.ordinal ?? 0) - (b.ordinal ?? 0));
  return terms
    .filter((t) => !year.term_template_id || t.term_template_id === year.term_template_id)
    .sort((a, b) => (a.ordinal ?? 0) - (b.ordinal ?? 0));
}

/**
 * The term that's on today; in a holiday, the next one; after the year, the last one; before
 * it, the first. Terms without dates: the first term.
 */
export function currentTermOf<T extends TermLike>(terms: readonly T[], now = new Date()): T | undefined {
  if (!terms.length) return undefined;
  if (terms.some((t) => !t.end_date)) return terms[0];
  return terms.find((t) => +now <= +new Date(t.end_date!)) ?? terms[terms.length - 1];
}

/** The given term id if it belongs to these terms, otherwise the current term's id. */
export function validTermId(terms: readonly TermLike[], id: string | null | undefined, now = new Date()): string {
  if (id && terms.some((t) => t.id === id)) return id;
  return currentTermOf(terms, now)?.id ?? "";
}

/** The label shown for a year in every dropdown. */
export const yearLabel = (y: YearLike) => `${y.name || "Unnamed year"}${isActiveYear(y) ? " (Active)" : ""}`;
