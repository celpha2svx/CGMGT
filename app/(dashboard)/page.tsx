import { requireStaffSession } from '@/lib/auth';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { RosterManager } from '@/components/RosterManager';
import { BatchPrep } from '@/components/BatchPrep';
import { BatchPanel } from '@/components/BatchPanel';
import { DashboardWorkspace } from '@/components/DashboardWorkspace';

export default async function DashboardPage() {
  const session = await requireStaffSession();
  const supabase = await createServerSupabaseClient();
  const { data: students, error } = await supabase
    .from('students')
    .select('id, sort_key, name, matric_no, is_default')
    .is('archived_at', null)
    .order('sort_key', { ascending: true })
    .order('id', { ascending: true });

  if (error) throw new Error('Unable to load the student roster.');

  const { data: batches, error: batchesError } = await supabase
    .from('export_batches')
    .select('id, course_code, course_title, status, link_open, created_at, exported_at')
    .order('created_at', { ascending: false })
    .limit(20);
  if (batchesError) throw new Error('Unable to load review batches.');

  const batchIds = (batches ?? []).map((batch) => batch.id);
  const [snapshotResult, flagResult, exportEventResult] = batchIds.length
    ? await Promise.all([
        supabase
          .from('export_batch_students')
          .select('id, batch_id, sn, name, matric_no, confirmed_at')
          .in('batch_id', batchIds)
          .order('sn', { ascending: true }),
        supabase
          .from('batch_flags')
          .select('id, batch_id, kind, batch_student_id, proposed_name, proposed_matric_no, comment, status, created_at')
          .in('batch_id', batchIds)
          .order('created_at', { ascending: false }),
        supabase
          .from('export_events')
          .select('id, batch_id, format, created_at')
          .in('batch_id', batchIds)
          .order('created_at', { ascending: false }),
      ])
    : [{ data: [], error: null }, { data: [], error: null }, { data: [], error: null }];
  if (snapshotResult.error || flagResult.error || exportEventResult.error) {
    throw new Error('Unable to load batch review details.');
  }

  const snapshots = snapshotResult.data ?? [];
  const flags = flagResult.data ?? [];
  const batchSummaries = (batches ?? []).map((batch) => {
    const batchSnapshots = snapshots.filter((row) => row.batch_id === batch.id);
    return {
      ...batch,
      students: batchSnapshots,
      flags: flags
        .filter((flag) => flag.batch_id === batch.id)
        .map((flag) => ({
          ...flag,
          student: batchSnapshots.find((row) => row.id === flag.batch_student_id) ?? null,
        })),
      exportEvents: (exportEventResult.data ?? []).filter((event) => event.batch_id === batch.id),
    };
  });

  const roster = students ?? [];
  const baseCount = roster.filter((student) => student.is_default).length;

  return (
    <DashboardWorkspace
      baseCount={baseCount}
      outstandingCount={roster.length - baseCount}
      reviewContent={
        <div className="dashboard-review-stack">
          <BatchPanel batches={batchSummaries} role={session.role} />
          <BatchPrep students={roster} role={session.role} />
        </div>
      }
      rosterContent={<RosterManager students={roster} />}
    />
  );
}
