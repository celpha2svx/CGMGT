import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import {
  consumePublicRateLimit,
  getOpenBatch,
  hashRequestIp,
  readJsonBody,
  reviewJson,
} from '@/lib/review-api';
import { publicFlagSchema, uuidSchema } from '@/lib/validation';

interface RouteContext {
  params: Promise<{ batchId: string }>;
}

export async function POST(request: Request, { params }: RouteContext) {
  const { batchId } = await params;
  if (!uuidSchema.safeParse(batchId).success) {
    return reviewJson({ error: { code: 'LINK_CLOSED', message: 'This review link is closed.' } }, 409);
  }
  const parsed = publicFlagSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return reviewJson({ error: { code: 'VALIDATION_FAILED', message: 'Check the details and try again.' } }, 400);
  }

  try {
    const admin = createAdminSupabaseClient();
    const batch = await getOpenBatch(admin, batchId);
    if (!batch || batch.status !== 'pending_review') {
      return reviewJson({ error: { code: 'LINK_CLOSED', message: 'This review link is closed.' } }, 409);
    }

    if (parsed.data.kind === 'row') {
      const { data: row, error } = await admin
        .from('export_batch_students')
        .select('id')
        .eq('id', parsed.data.batchStudentId)
        .eq('batch_id', batchId)
        .maybeSingle();
      if (error) throw new Error('Student row could not be checked.');
      if (!row) return reviewJson({ error: { code: 'NOT_FOUND', message: 'Student row not found.' } }, 404);
    }

    if (parsed.data.website) return reviewJson({ ok: true }, 201);

    const ipHash = hashRequestIp(request);
    const ipAllowed = await consumePublicRateLimit(admin, `flag:${ipHash}`, 10, 600);
    if (!ipAllowed) return reviewJson({ error: { code: 'RATE_LIMITED', message: 'Too many requests.' } }, 429);
    const batchAllowed = await consumePublicRateLimit(admin, `flag-batch:${batchId}`, 100, 3600);
    if (!batchAllowed) return reviewJson({ error: { code: 'RATE_LIMITED', message: 'Too many requests.' } }, 429);

    const flag = parsed.data;
    const { error } = await admin.rpc('submit_review_flag', {
      p_batch_id: batchId,
      p_kind: flag.kind,
      p_batch_student_id: flag.kind === 'row' ? flag.batchStudentId : null,
      p_proposed_name: flag.kind === 'missing' ? flag.proposedName : null,
      p_proposed_matric_no: flag.kind === 'missing' ? flag.proposedMatricNo || null : null,
      p_comment: flag.comment || null,
      p_submitter_ip_hash: ipHash,
    });
    if (error) {
      if (error.message.includes('LINK_CLOSED')) {
        return reviewJson({ error: { code: 'LINK_CLOSED', message: 'This review link is closed.' } }, 409);
      }
      if (error.message.includes('NOT_FOUND')) {
        return reviewJson({ error: { code: 'NOT_FOUND', message: 'Student row not found.' } }, 404);
      }
      throw new Error('Flag could not be submitted.');
    }
    return reviewJson({ ok: true }, 201);
  } catch {
    return reviewJson({ error: { code: 'SERVER_ERROR', message: 'Flag could not be submitted.' } }, 500);
  }
}