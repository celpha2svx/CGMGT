import { describe, expect, it } from 'vitest';
import { getMatricFormatWarning, normalizeMatric, normalizeStudentName } from '@/lib/matric';

describe('normalizeMatric', () => {
  it('matches the shared SQL test vector', () => {
    expect(normalizeMatric(' etr /2023/ 001 ')).toBe('ETR/2023/001');
  });

  it('uppercases, collapses internal spaces, and trims', () => {
    expect(normalizeMatric('  gly / 2019 /  051  ')).toBe('GLY/2019/051');
    expect(normalizeMatric('etr/2023/095')).toBe('ETR/2023/095');
    expect(normalizeMatric('  etr   2023   001  ')).toBe('ETR 2023 001');
  });
});

describe('getMatricFormatWarning', () => {
  it('returns null for standard PREFIX/YYYY/NNN format', () => {
    expect(getMatricFormatWarning('ETR/2023/001')).toBeNull();
    expect(getMatricFormatWarning(' gly / 2019 / 051 ')).toBeNull();
  });

  it('returns a warning string for non-standard formats', () => {
    expect(getMatricFormatWarning('ETR-2023-001')).toBeTruthy();
    expect(getMatricFormatWarning('PENDING')).toBeTruthy();
  });

  it('returns null for empty input', () => {
    expect(getMatricFormatWarning('   ')).toBeNull();
  });
});

describe('normalizeStudentName', () => {
  it('trims without altering capitals or hyphens (D-23)', () => {
    expect(normalizeStudentName('  ESATE GLORY NOKORO-OSOWOR  ')).toBe('ESATE GLORY NOKORO-OSOWOR');
    expect(normalizeStudentName('  Abiona Daniel Oluwatunmise ')).toBe('Abiona Daniel Oluwatunmise');
  });
});
