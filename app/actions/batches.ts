'use server';

import { requireRepSession, requireStaffSession } from '@/lib/auth';
import { applyFlagSchema, createBatchSchema, studentInputSchema, uuidSchema } from '@/lib/validation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { z } from 'zod';

export type BatchActionResult =
  | { ok: true; batchId: string }
  | { ok: false; error: string };

export type OneOffStudentResult =
  | {
      ok: true;
      student: { id: string; sort_key: number; name: string; matric_no: string; is_default: false };
    }
  | { ok: false; error: string };

export type BatchMutationResult =
  | { ok: true; batchId?: string; unconfirmed?: number }
  | { ok: false; error: string };

function studentDatabaseError(code?: string): string {
  return code === '23505'
    ? 'A student with that matric number already exists.'
    : 'The student could not be added. Please try again.';
}

export async function createBatch(input: unknown): Promise<BatchActionResult> {
  await requireRepSession();
  const parsed = createBatchSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid batch details.' };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc('create_batch', {
    p_course_code: parsed.data.courseCode,
    p_course_title: parsed.data.courseTitle,
    p_student_ids: parsed.data.studentIds,
  });
  if (error) {
    const message = error.message;
    if (message.includes('COURSE_ALREADY_PENDING')) {
      return { ok: false, error: 'A review is already open for this course.' };
    }
    if (message.includes('EMPTY_BATCH')) {
      return { ok: false, error: 'Select at least one student.' };
    }
    return { ok: false, error: 'The review batch could not be created. Please try again.' };
  }
  return { ok: true, batchId: data };
}

export async function addOneOffStudent(input: unknown): Promise<OneOffStudentResult> {
  await requireRepSession();
  const parsed = studentInputSchema.safeParse({
    ...(typeof input === 'object' && input !== null ? input : {}),
    isDefault: false,
  });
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
  if (lookupError) return { ok: false, error: 'The student could not be added. Please try again.' };

  const { data, error } = await supabase
    .from('students')
    .insert({
      name: parsed.data.name,
      matric_no: parsed.data.matricNo,
      is_default: false,
      sort_key: (lastStudent?.sort_key ?? 0) + 1,
    })
    .select('id, sort_key, name, matric_no')
    .single();
  if (error || !data) return { ok: false, error: studentDatabaseError(error?.code) };

  return { ok: true, student: { ...data, is_default: false } };
}

export async function setBatchLinkOpen(input: unknown): Promise<BatchMutationResult> {
  await requireRepSession();
  const parsed = z.object({ batchId: uuidSchema, open: z.boolean() }).strict().safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid review link details.' };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc('set_link_open', {
    p_batch_id: parsed.data.batchId,
    p_open: parsed.data.open,
  });
  return error
    ? { ok: false, error: 'The review link could not be updated.' }
    : { ok: true };
}

export async function applyBatchFlag(input: unknown): Promise<BatchMutationResult> {
  await requireStaffSession();
  const parsed = applyFlagSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid correction.' };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc('apply_flag', {
    p_flag_id: parsed.data.flagId,
    p_name: parsed.data.name,
    p_matric_no: parsed.data.matricNo,
  });
  return error
    ? { ok: false, error: 'The correction could not be applied. Check the matric number and batch status.' }
    : { ok: true };
}

export async function dismissBatchFlag(input: unknown): Promise<BatchMutationResult> {
  await requireStaffSession();
  const parsed = uuidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid flag identifier.' };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc('dismiss_flag', { p_flag_id: parsed.data });
  return error
    ? { ok: false, error: 'The flag could not be dismissed. Refresh and try again.' }
    : { ok: true };
}

export async function unlockBatch(input: unknown): Promise<BatchMutationResult> {
  await requireRepSession();
  const parsed = uuidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid batch identifier.' };

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc('unlock_batch', { p_batch_id: parsed.data });
  if (error) return { ok: false, error: 'The batch could not be unlocked. Resolve open flags first.' };
  return { ok: true, unconfirmed: data.unconfirmed };
}

export async function resyncBatch(input: unknown): Promise<BatchMutationResult> {
  await requireRepSession();
  const parsed = uuidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid batch identifier.' };

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc('resync_batch', { p_source_batch_id: parsed.data });
  if (error) return { ok: false, error: 'The batch could not be resynced. Check that no review is already open.' };
  return { ok: true, batchId: data };
}

export async function markBatchExported(input: unknown): Promise<BatchMutationResult> {
  await requireRepSession();
  const parsed = z.object({ batchId: uuidSchema, format: z.enum(['docx', 'xlsx']) }).strict().safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid batch identifier.' };

  const supabase = await createServerSupabaseClient();
  const { error: markError } = await supabase.rpc('mark_exported', { p_batch_id: parsed.data.batchId });
  if (markError) return { ok: false, error: 'The file downloaded, but the batch could not be marked as exported.' };

  const { error: logError } = await supabase.rpc('record_export', {
    p_batch_id: parsed.data.batchId,
    p_format: parsed.data.format,
  });
  return logError
    ? { ok: false, error: 'The file downloaded, but export history could not be updated.' }
    : { ok: true };
}