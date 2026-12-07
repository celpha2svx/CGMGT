import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import {
  consumePublicRateLimit,
  getOpenBatch,
  hashRequestIp,
  readJsonBody,
  reviewJson,
} from '@/lib/review-api';
import { confirmReviewSchema, uuidSchema } from '@/lib/validation';

interface RouteContext {
  params: Promise<{ batchId: string }>;
}

export async function POST(request: Request, { params }: RouteContext) {
  const { batchId } = await params;
  if (!uuidSchema.safeParse(batchId).success) {
    return reviewJson({ error: { code: 'LINK_CLOSED', message: 'This review link is closed.' } }, 409);
  }
  const parsed = confirmReviewSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return reviewJson({ error: { code: 'VALIDATION_FAILED', message: 'Invalid confirmation.' } }, 400);
  }

  try {
    const admin = createAdminSupabaseClient();
    const batch = await getOpenBatch(admin, batchId);
    if (!batch || batch.status !== 'pending_review') {
      return reviewJson({ error: { code: 'LINK_CLOSED', message: 'This review link is closed.' } }, 409);
    }

    const { data: row, error: rowError } = await admin
      .from('export_batch_students')
      .select('id')
      .eq('id', parsed.data.batchStudentId)
      .eq('batch_id', batchId)
      .maybeSingle();
    if (rowError) throw new Error('Student row could not be checked.');
    if (!row) return reviewJson({ error: { code: 'NOT_FOUND', message: 'Student row not found.' } }, 404);

    const ipHash = hashRequestIp(request);
    const allowed = await consumePublicRateLimit(admin, `confirm:${ipHash}`, 60, 600);
    if (!allowed) return reviewJson({ error: { code: 'RATE_LIMITED', message: 'Too many requests.' } }, 429);

    const { data: confirmed, error } = await admin.rpc('confirm_batch_student', {
      p_batch_id: batchId,
      p_batch_student_id: parsed.data.batchStudentId,
    });
    if (error) {
      if (error.message.includes('LINK_CLOSED')) {
        return reviewJson({ error: { code: 'LINK_CLOSED', message: 'This review link is closed.' } }, 409);
      }
      throw new Error('Confirmation failed.');
    }
    if (!confirmed) return reviewJson({ error: { code: 'NOT_FOUND', message: 'Student row not found.' } }, 404);
    return reviewJson({ ok: true, confirmed: true });
  } catch {
    return reviewJson({ error: { code: 'SERVER_ERROR', message: 'Confirmation could not be saved.' } }, 500);
  }
}