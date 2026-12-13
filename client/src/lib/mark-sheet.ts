/**
 * Marks entry: a class split into streams has one copy of each assessment per stream, so the
 * picker merges the copies into one choice and the mark sheet shows every stream's students.
 */

export interface ClassAssessment {
  id: string;
  name: string;
  type?: string;
  academic_year_id?: string;
  term_template_item_id?: string;
  component_id?: string;
  component?: { id?: string; name?: string; subject?: { name?: string } };
}

export interface ClassLike {
  id: string;
  name: string;
  stream_name?: string | null;
  assessments?: ClassAssessment[];
}

export interface AssessmentChoice {
  /** The same for every stream's copy */
  key: string;
  label: string;
  /** One per stream (or just one for a class without streams) */
  copies: { id: string; stream: string | null }[];
}

const keyOf = (a: ClassAssessment) =>
  [a.component_id ?? a.component?.id ?? `${a.component?.subject?.name}/${a.component?.name}`, a.name, a.type ?? ""].join("|");

/** The assessments of a class (its streams, or the class itself) in a year and term, each listed once. */
export function assessmentChoices(classes: ClassLike[], yearId: string, termId: string, typeLabel: (t?: string) => string = (t) => t ?? ""): AssessmentChoice[] {
  const byKey = new Map<string, AssessmentChoice>();
  for (const c of classes) {
    for (const a of c.assessments ?? []) {
      if (a.academic_year_id !== yearId || a.term_template_item_id !== termId) continue;
      const key = keyOf(a);
      let choice = byKey.get(key);
      if (!choice) {
        const type = typeLabel(a.type);
        choice = {
          key,
          label: `${a.component?.subject?.name ?? "Subject"}: ${a.component?.name ?? "Paper"} (${a.name}${type && type !== a.name ? `, ${type}` : ""})`,
          copies: [],
        };
        byKey.set(key, choice);
      }
      choice.copies.push({ id: a.id, stream: c.stream_name ?? null });
    }
  }
  return Array.from(byKey.values()).sort((x, y) => x.label.localeCompare(y.label));
}

export interface MarkRow {
  studentId: string;
  score: number | null;
  remarks: string | null;
}

export interface Draft {
  score: string;
  remarks: string;
}

export interface MarkChange {
  studentId: string;
  score: number | null;
  remarks?: string;
}

/**
 * What to save: rows whose score or remark was changed. An emptied score clears the mark.
 * Returns problems by student instead when a score isn't a number from 0 to the maximum.
 */
export function markChanges(rows: MarkRow[], drafts: Record<string, Draft | undefined>, maxScore: number): { changes: MarkChange[]; problems: Record<string, string> } {
  const changes: MarkChange[] = [];
  const problems: Record<string, string> = {};
  for (const row of rows) {
    const d = drafts[row.studentId];
    if (!d) continue;
    const text = d.score.trim();
    const score = text === "" ? null : Number(text);
    if (score !== null && (!Number.isFinite(score) || score < 0 || score > maxScore)) {
      problems[row.studentId] = `Enter a mark from 0 to ${maxScore}.`;
      continue;
    }
    const remarks = d.remarks.trim();
    if (score === row.score && remarks === (row.remarks ?? "")) continue;
    if (score === null && row.score === null) continue; // only a remark on an unmarked student
    changes.push(score === null ? { studentId: row.studentId, score: null } : { studentId: row.studentId, score, remarks });
  }
  return { changes, problems };
}
