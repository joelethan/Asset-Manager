/** Academic year & term rules shared by every year/term dropdown. Pure: no React, no API. */

export interface YearLike {
  id: string;
  name?: string | null;
  status?: string | null;
  start_date?: string | Date | null;
  end_date?: string | Date | null;
  term_template_id?: string | null;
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

/** The terms of a year, in order. */
export function termsOfYear<T extends TermLike>(terms: readonly T[], year: YearLike | undefined): T[] {
  if (!year) return [];
  return terms
    .filter((t) => !year.term_template_id || t.term_template_id === year.term_template_id)
    .sort((a, b) => (a.ordinal ?? 0) - (b.ordinal ?? 0));
}

// Month*100+day, so the comparison works whatever year the template dates were entered for.
const md = (d: Date) => (d.getUTCMonth() + 1) * 100 + d.getUTCDate();

/** The term running today (by month and day), else the first term. */
export function currentTermOf<T extends TermLike>(terms: readonly T[], now = new Date()): T | undefined {
  if (!terms.length) return undefined;
  const today = md(now);
  const running = terms.find((t) => {
    if (!t.start_date || !t.end_date) return false;
    const s = md(new Date(t.start_date));
    const e = md(new Date(t.end_date));
    return s <= e ? s <= today && today <= e : today >= s || today <= e; // a term may run over New Year
  });
  return running ?? terms[0];
}

/** The given term id if it belongs to these terms, otherwise the current term's id. */
export function validTermId(terms: readonly TermLike[], id: string | null | undefined, now = new Date()): string {
  if (id && terms.some((t) => t.id === id)) return id;
  return currentTermOf(terms, now)?.id ?? "";
}

/** The label shown for a year in every dropdown. */
export const yearLabel = (y: YearLike) => `${y.name || "Unnamed year"}${isActiveYear(y) ? " (Active)" : ""}`;
