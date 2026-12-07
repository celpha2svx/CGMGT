import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'csv-parse/sync';
import { createClient } from '@supabase/supabase-js';
import { normalizeMatric, normalizeStudentName } from '../lib/matric';
import type { Database } from '../lib/supabase/types';

type CsvRow = Record<string, string>;

function canonicalHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findHeader(headers: string[], aliases: string[]): string | undefined {
  return headers.find((header) => aliases.includes(canonicalHeader(header)));
}

async function seedRoster() {
  const csvPath = join(process.cwd(), 'roster_seed.csv');
  const records = parse(readFileSync(csvPath), {
    bom: true,
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as CsvRow[];
  if (records.length === 0) throw new Error('The roster CSV contains no student rows.');

  const headers = Object.keys(records[0]);
  const nameHeader = findHeader(headers, ['name', 'fullname', 'studentname']);
  const matricHeader = findHeader(headers, ['matricno', 'matricnumber', 'matric', 'regno']);
  const sortHeader = findHeader(headers, ['sortkey', 'sn', 'serialno', 'serialnumber']);
  if (!nameHeader || !matricHeader) {
    throw new Error('The roster CSV must include name and matric number columns.');
  }

  const seedRows = records.map((record, index) => {
    const name = normalizeStudentName(record[nameHeader] ?? '');
    const matricNo = normalizeMatric(record[matricHeader] ?? '');
    const sortKey = sortHeader ? Number(record[sortHeader]) : index + 1;
    if (!name || !matricNo || !Number.isSafeInteger(sortKey) || sortKey < 1) {
      throw new Error(`Invalid roster data at CSV record ${index + 2}.`);
    }
    return { name, matric_no: matricNo, sort_key: sortKey };
  });

  const seenMatricNumbers = new Set<string>();
  for (const row of seedRows) {
    if (seenMatricNumbers.has(row.matric_no)) {
      throw new Error(`Duplicate matric number in roster CSV: ${row.matric_no}`);
    }
    seenMatricNumbers.add(row.matric_no);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before seeding.');
  }
  const supabase = createClient<Database>(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: activeStudents, error: lookupError } = await supabase
    .from('students')
    .select('id, matric_no')
    .is('archived_at', null);
  if (lookupError) throw lookupError;

  const existingByMatric = new Map(
    (activeStudents ?? []).map((student) => [student.matric_no, student.id]),
  );
  let inserted = 0;
  let updated = 0;

  for (const row of seedRows) {
    const existingId = existingByMatric.get(row.matric_no);
    const query = existingId
      ? supabase.from('students').update({ ...row, is_default: true }).eq('id', existingId)
      : supabase.from('students').insert({ ...row, is_default: true });
    const { error } = await query;
    if (error) throw error;
    if (existingId) updated += 1;
    else inserted += 1;
  }

  console.log(`Roster seed complete: ${inserted} inserted, ${updated} updated.`);
}

seedRoster().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Roster seed failed.');
  process.exitCode = 1;
});