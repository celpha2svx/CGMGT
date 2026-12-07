/**
 * Matric number normalization and format warning helper (BR-08, D-20).
 * Must match SQL `public.normalize_matric(text)` identically.
 */

export function normalizeMatric(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ');
}

/**
 * Matches standard PREFIX/YYYY/NNN format (e.g. ETR/2023/001).
 * Used only for non-blocking warnings in the UI (D-20).
 */
export const MATRIC_STANDARD_PATTERN = /^[A-Z0-9]+\/\d{4}\/\d{3,}$/;

export function getMatricFormatWarning(rawOrNormalized: string): string | null {
  const normalized = normalizeMatric(rawOrNormalized);
  if (!normalized) return null;
  if (!MATRIC_STANDARD_PATTERN.test(normalized)) {
    return 'Matric number does not match PREFIX/YYYY/NNN (e.g. ETR/2023/001). You can still save if intentional.';
  }
  return null;
}

/**
 * Preserves capitalization and hyphens as listed; trims leading/trailing whitespace only (D-23).
 */
export function normalizeStudentName(raw: string): string {
  return raw.trim();
}
