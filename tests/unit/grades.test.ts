import { describe, expect, it } from 'vitest';
import {
  buildGradeFormula,
  buildTotalFormula,
  computeTotal,
  gradeFromTotal,
  isPassingGrade,
} from '@/lib/grades';

describe('gradeFromTotal (D-02, A-06)', () => {
  it.each([
    [0, 'F'],
    [39.5, 'F'],
    [39.9, 'F'],
    [40, 'E'],
    [44.9, 'E'],
    [45, 'D'],
    [49.9, 'D'],
    [50, 'C'],
    [59.9, 'C'],
    [60, 'B'],
    [69.5, 'B'],
    [69.9, 'B'],
    [70, 'A'],
    [100, 'A'],
  ])('maps score %s to grade %s', (score, expected) => {
    expect(gradeFromTotal(score)).toBe(expected);
  });

  it('treats E and above as PASSED, F as FAILED', () => {
    expect(isPassingGrade('A')).toBe(true);
    expect(isPassingGrade('B')).toBe(true);
    expect(isPassingGrade('C')).toBe(true);
    expect(isPassingGrade('D')).toBe(true);
    expect(isPassingGrade('E')).toBe(true);
    expect(isPassingGrade('F')).toBe(false);
  });
});

describe('computeTotal', () => {
  it('returns blank unless both scores are numbers', () => {
    expect(computeTotal('', 40)).toBe('');
    expect(computeTotal(25, '')).toBe('');
    expect(computeTotal(null, null)).toBe('');
    expect(computeTotal(undefined, 50)).toBe('');
    expect(computeTotal(Number.NaN, 50)).toBe('');
    expect(computeTotal(25, 45)).toBe(70);
  });
});

describe('Excel formula builders', () => {
  it('generates exact Total and Gr formulas for a row', () => {
    expect(buildTotalFormula(8)).toBe('IF(AND(ISNUMBER(D8),ISNUMBER(E8)),D8+E8,"")');
    expect(buildGradeFormula(8)).toBe(
      'IF(ISNUMBER(F8),IF(F8>=70,"A",IF(F8>=60,"B",IF(F8>=50,"C",IF(F8>=45,"D",IF(F8>=40,"E","F"))))),"")',
    );
  });
});
