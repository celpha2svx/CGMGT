export type ExportFormat = 'docx' | 'xlsx';

export function buildExportFilename(
  courseCode: string,
  format: ExportFormat,
  date = new Date(),
): string {
  const courseKey = courseCode.toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9_-]/g, '_');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const dateParts = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${courseKey}_${dateParts.year}-${dateParts.month}-${dateParts.day}.${format}`;
}