import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { closedReviewResponse, reviewJson } from '@/lib/review-api';
import { uuidSchema } from '@/lib/validation';

interface RouteContext {
  params: Promise<{ batchId: string }>;
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { batchId } = await params;
  if (!uuidSchema.safeParse(batchId).success) return closedReviewResponse(batchId);

  try {
    const admin = createAdminSupabaseClient();
    const { data: batch, error: batchError } = await admin
      .from('export_batches')
      .select('id, course_code, course_title, status, link_open')
      .eq('id', batchId)
      .maybeSingle();
    if (batchError) throw new Error('Review batch could not be loaded.');
    if (!batch || !batch.link_open) return closedReviewResponse(batchId);

    const [rowsResult, flagsResult] = await Promise.all([
      admin
        .from('export_batch_students')
        .select('id, sn, name, matric_no, confirmed_at')
        .eq('batch_id', batchId)
        .order('sn', { ascending: true }),
      admin
        .from('batch_flags')
        .select('id', { count: 'exact', head: true })
        .eq('batch_id', batchId)
        .eq('status', 'open'),
    ]);
    if (rowsResult.error || flagsResult.error) throw new Error('Review list could not be loaded.');

    const rows = rowsResult.data ?? [];
    const confirmed = rows.filter((row) => row.confirmed_at !== null).length;
    return reviewJson({
      batch: {
        id: batch.id,
        courseCode: batch.course_code,
        courseTitle: batch.course_title,
        status: batch.status,
        linkOpen: batch.link_open,
      },
      progress: { confirmed, total: rows.length, openFlags: flagsResult.count ?? 0 },
      students: rows.map((row) => ({
        id: row.id,
        sn: row.sn,
        name: row.name,
        matricNo: row.matric_no,
        confirmed: row.confirmed_at !== null,
      })),
    });
  } catch {
    return reviewJson({ error: { code: 'SERVER_ERROR', message: 'Review list could not be loaded.' } }, 500);
  }
}