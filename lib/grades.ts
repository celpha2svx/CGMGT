/**
 * Single source of truth for grade bands and score caps (D-02, A-04, A-06, BR-06).
 * Lower-bound thresholds without rounding: 69.5 -> B, 39.5 -> F.
 */

export type GradeLetter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export interface GradeBand {
  grade: GradeLetter;
  minScore: number;
  passed: boolean;
}

export const SCORE_CAPS = {
  CA_MAX: 40,
  EXAM_MAX: 60,
  TOTAL_MAX: 100,
} as const;

export const GRADE_BANDS: readonly GradeBand[] = [
  { grade: 'A', minScore: 70, passed: true },
  { grade: 'B', minScore: 60, passed: true },
  { grade: 'C', minScore: 50, passed: true },
  { grade: 'D', minScore: 45, passed: true },
  { grade: 'E', minScore: 40, passed: true },
  { grade: 'F', minScore: 0, passed: false },
] as const;

export function gradeFromTotal(total: number): GradeLetter {
  if (!Number.isFinite(total) || total < 0) {
    throw new RangeError(`Invalid total score: ${total}`);
  }
  for (const band of GRADE_BANDS) {
    if (total >= band.minScore) {
      return band.grade;
    }
  }
  return 'F';
}

export function isPassingGrade(grade: GradeLetter): boolean {
  return grade !== 'F';
}

export function computeTotal(ca: unknown, exam: unknown): number | '' {
  if (typeof ca !== 'number' || typeof exam !== 'number') {
    return '';
  }
  if (!Number.isFinite(ca) || !Number.isFinite(exam)) {
    return '';
  }
  return ca + exam;
}

export function buildTotalFormula(row: number, caCol = 'D', examCol = 'E'): string {
  return `IF(AND(ISNUMBER(${caCol}${row}),ISNUMBER(${examCol}${row})),${caCol}${row}+${examCol}${row},"")`;
}

export function buildGradeFormula(row: number, totalCol = 'F'): string {
  const [a, b, c, d, e] = GRADE_BANDS;
  const ref = `${totalCol}${row}`;
  return (
    `IF(ISNUMBER(${ref}),` +
    `IF(${ref}>=${a.minScore},"${a.grade}",` +
    `IF(${ref}>=${b.minScore},"${b.grade}",` +
    `IF(${ref}>=${c.minScore},"${c.grade}",` +
    `IF(${ref}>=${d.minScore},"${d.grade}",` +
    `IF(${ref}>=${e.minScore},"${e.grade}","F"))))),"")`
  );
}
