import { NextResponse } from 'next/server';
import { getStaffSession } from '@/lib/auth';
import { buildDocx } from '@/lib/export/docx';
import { buildExportFilename, type ExportFormat } from '@/lib/export/filename';
import { buildXlsx } from '@/lib/export/xlsx';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { uuidSchema } from '@/lib/validation';

export const runtime = 'nodejs';

interface RouteContext {
  params: Promise<{ id: string }>;
}

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function GET(request: Request, { params }: RouteContext) {
  const session = await getStaffSession();
  if (!session) return jsonError('NOT_ALLOWED', 'Authentication required.', 401);
  if (session.role !== 'rep') return jsonError('NOT_ALLOWED', 'Course rep access required.', 403);

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return jsonError('NOT_FOUND', 'Batch not found.', 404);
  const formatValue = new URL(request.url).searchParams.get('format');
  if (formatValue !== 'docx' && formatValue !== 'xlsx') {
    return jsonError('VALIDATION_FAILED', 'Choose docx or xlsx format.', 400);
  }
  const format: ExportFormat = formatValue;

  const supabase = await createServerSupabaseClient();
  const { data: batch, error: batchError } = await supabase
    .from('export_batches')
    .select('id, course_code, course_title, status')
    .eq('id', id)
    .maybeSingle();
  if (batchError) return jsonError('SERVER_ERROR', 'The batch could not be loaded.', 500);
  if (!batch) return jsonError('NOT_FOUND', 'Batch not found.', 404);
  if (batch.status !== 'ready' && batch.status !== 'exported') {
    return jsonError('BATCH_NOT_READY', 'Unlock the batch before exporting.', 409);
  }

  const { data: students, error: studentsError } = await supabase
    .from('export_batch_students')
    .select('sn, name, matric_no')
    .eq('batch_id', id)
    .order('sn', { ascending: true });
  if (studentsError) return jsonError('SERVER_ERROR', 'The batch rows could not be loaded.', 500);

  try {
    const exportData = {
      courseCode: batch.course_code,
      courseTitle: batch.course_title,
      students: students ?? [],
    };
    const content = format === 'docx' ? await buildDocx(exportData) : await buildXlsx(exportData);
    const filename = buildExportFilename(batch.course_code, format);
    const contentType = format === 'docx'
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    return new Response(Uint8Array.from(content), {
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return jsonError('EXPORT_FAILED', 'The score sheet could not be generated.', 500);
  }
}