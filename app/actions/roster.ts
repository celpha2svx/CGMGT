'use server';

import { requireStaffSession } from '@/lib/auth';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { studentInputSchema, studentUpdateSchema, uuidSchema } from '@/lib/validation';
import { z } from 'zod';

type ActionResult = { ok: true } | { ok: false; error: string };

function databaseError(error: { code?: string } | null): ActionResult | null {
  if (!error) return null;
  if (error.code === '23505') {
    return { ok: false, error: 'A student with that matric number already exists.' };
  }
  return { ok: false, error: 'The roster could not be updated. Please try again.' };
}

export async function addStudent(input: unknown): Promise<ActionResult> {
  await requireStaffSession();
  const parsed = studentInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid student details.' };
  }

  const supabase = await createServerSupabaseClient();
  const { data: lastStudent, error: lookupError } = await supabase
    .from('students')
    .select('sort_key')
    .order('sort_key', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lookupError) return databaseError(lookupError)!;

  const { isDefault, matricNo, name } = parsed.data;
  const { error } = await supabase.from('students').insert({
    name,
    matric_no: matricNo,
    is_default: isDefault,
    sort_key: (lastStudent?.sort_key ?? 0) + 1,
  });
  return databaseError(error) ?? { ok: true };
}

export async function updateStudent(input: unknown): Promise<ActionResult> {
  await requireStaffSession();
  const parsed = studentUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid student details.' };
  }

  const supabase = await createServerSupabaseClient();
  const { id, name, matricNo } = parsed.data;
  const { error } = await supabase
    .from('students')
    .update({ name, matric_no: matricNo, updated_at: new Date().toISOString() })
    .eq('id', id)
    .is('archived_at', null);
  return databaseError(error) ?? { ok: true };
}

export async function archiveStudent(input: unknown): Promise<ActionResult> {
  await requireStaffSession();
  const parsed = uuidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid student identifier.' };

  const supabase = await createServerSupabaseClient();
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('students')
    .update({ archived_at: now, updated_at: now })
    .eq('id', parsed.data)
    .is('archived_at', null);
  return databaseError(error) ?? { ok: true };
}

export async function setStudentDefault(input: unknown): Promise<ActionResult> {
  await requireStaffSession();
  const parsed = z.object({ id: uuidSchema, isDefault: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid student details.' };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from('students')
    .update({ is_default: parsed.data.isDefault, updated_at: new Date().toISOString() })
    .eq('id', parsed.data.id)
    .is('archived_at', null);
  return databaseError(error) ?? { ok: true };
}