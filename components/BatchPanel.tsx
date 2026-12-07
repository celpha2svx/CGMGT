'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Flag, Link2, LockKeyhole, RotateCcw, UnlockKeyhole } from 'lucide-react';
import { ExportSheet } from '@/components/ExportSheet';
import {
  applyBatchFlag,
  dismissBatchFlag,
  resyncBatch,
  setBatchLinkOpen,
  unlockBatch,
} from '@/app/actions/batches';
import type { BatchStatus, FlagKind, FlagStatus, StaffRole } from '@/lib/supabase/types';

interface SnapshotStudent {
  id: string;
  sn: number;
  name: string;
  matric_no: string;
  confirmed_at: string | null;
}

interface BatchFlag {
  id: string;
  kind: FlagKind;
  batch_student_id: string | null;
  proposed_name: string | null;
  proposed_matric_no: string | null;
  comment: string | null;
  status: FlagStatus;
  created_at: string;
  student: SnapshotStudent | null;
}

interface BatchSummary {
  id: string;
  course_code: string;
  course_title: string;
  status: BatchStatus;
  link_open: boolean;
  created_at: string;
  exported_at: string | null;
  students: SnapshotStudent[];
  flags: BatchFlag[];
  exportEvents: { id: string; format: 'docx' | 'xlsx'; created_at: string }[];
}

interface BatchPanelProps {
  batches: BatchSummary[];
  role: StaffRole;
}

export function BatchPanel({ batches, role }: BatchPanelProps) {
  const router = useRouter();
  const flagsDialog = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const current = batches.find((batch) => batch.status === 'pending_review' || batch.status === 'ready');
  const history = current ? batches.filter((batch) => batch.id !== current.id) : batches;
  const openFlags = current?.flags.filter((flag) => flag.status === 'open') ?? [];
  const isRep = role === 'rep';

  async function finishAction(action: Promise<{ ok: boolean; error?: string }>, success: string) {
    setBusy(true);
    setNotice('');
    try {
      const result = await action;
      if (!result.ok) {
        setNotice(result.error ?? 'The batch could not be updated.');
        return false;
      }
      setNotice(success);
      router.refresh();
      return true;
    } catch {
      setNotice('The batch could not be updated. Please try again.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function copyReviewLink(batchId: string) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/review/${batchId}`);
      setNotice('Review link copied.');
    } catch {
      setNotice('The review link could not be copied.');
    }
  }

  async function toggleLink() {
    if (!current) return;
    await finishAction(
      setBatchLinkOpen({ batchId: current.id, open: !current.link_open }),
      current.link_open ? 'Review link closed.' : 'Review link reopened.',
    );
  }

  async function handleUnlock() {
    if (!current) return;
    const unconfirmed = current.students.filter((student) => !student.confirmed_at).length;
    if (!window.confirm(`Unlock this batch for export? ${unconfirmed} students have not confirmed.`)) return;
    await finishAction(unlockBatch(current.id), 'Batch unlocked. The review link is now closed.');
  }

  async function handleResync(batchId: string) {
    if (!window.confirm('Create a new review batch using the latest roster details?')) return;
    await finishAction(resyncBatch(batchId), 'A new review batch was created.');
  }

  async function handleApply(event: React.FormEvent<HTMLFormElement>, flagId: string) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const applied = await finishAction(
      applyBatchFlag({
        flagId,
        name: String(formData.get('name') ?? ''),
        matricNo: String(formData.get('matricNo') ?? ''),
      }),
      'Correction applied.',
    );
    if (applied) flagsDialog.current?.close();
  }

  async function handleDismiss(flagId: string) {
    const dismissed = await finishAction(dismissBatchFlag(flagId), 'Flag dismissed.');
    if (dismissed) flagsDialog.current?.close();
  }

  return (
    <section className="dashboard-batch-section">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="dashboard-eyebrow">Current course</p>
          <h2 className="dashboard-section-title">Review & export</h2>
        </div>
        {current && (
          <div className="batch-quick-actions">
            {current.status === 'pending_review' && current.link_open && (
              <button type="button" onClick={() => void copyReviewLink(current.id)} className="dashboard-primary-action">
                <Copy size={16} /> Copy review link
              </button>
            )}
            <button type="button" onClick={() => flagsDialog.current?.showModal()} className="dashboard-secondary-action">
              <Flag size={16} /> Flags <span className="batch-action-count">{openFlags.length}</span>
            </button>
          </div>
        )}
      </div>

      {current ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold">{current.course_code}: {current.course_title}</h3>
              <span className="dashboard-status">
                {current.status.replace('_', ' ')}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-700">
              Confirmed {current.students.filter((student) => student.confirmed_at).length} / {current.students.length}
              {' · '}{openFlags.length} open flags
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Review link {current.link_open ? 'open' : 'closed'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isRep && current.status === 'pending_review' && (
              <>
                <button type="button" onClick={() => void toggleLink()} disabled={busy} className="dashboard-secondary-action disabled:opacity-50">
                  <Link2 size={16} />
                  {current.link_open ? 'Close link' : 'Reopen link'}
                </button>
                <button type="button" onClick={() => void handleUnlock()} disabled={busy || openFlags.length > 0} title={openFlags.length ? 'Resolve open flags first' : undefined} className="dashboard-primary-action disabled:opacity-50">
                  {current.link_open ? <LockKeyhole size={16} /> : <UnlockKeyhole size={16} />}
                  Unlock for export
                </button>
              </>
            )}
            {isRep && (current.status === 'ready' || current.status === 'exported') && (
              <ExportSheet batchId={current.id} />
            )}
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-600">{isRep ? 'No review batch yet.' : 'No review open.'}</p>
      )}

      {history.length > 0 && (
        <div className="mt-6 border-t border-slate-200 pt-4">
          <h3 className="text-sm font-semibold uppercase text-slate-600">History</h3>
          <ul className="mt-2 divide-y divide-slate-200">
            {history.map((batch) => (
              <li key={batch.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <span className="font-semibold">{batch.course_code}</span>
                  <span className="ml-2 text-slate-700">{batch.course_title}</span>
                  <span className="ml-2 rounded-sm bg-slate-100 px-2 py-1 text-xs uppercase text-slate-700">{batch.status}</span>
                  {batch.exportEvents.length > 0 ? (
                    <ul className="mt-1 text-xs text-slate-500">
                      {batch.exportEvents.map((event) => (
                        <li key={event.id}>Downloaded {event.format.toUpperCase()} on {new Date(event.created_at).toLocaleDateString()}</li>
                      ))}
                    </ul>
                  ) : batch.exported_at ? (
                    <p className="mt-1 text-xs text-slate-500">Exported {new Date(batch.exported_at).toLocaleDateString()}</p>
                  ) : null}
                </div>
                {isRep && batch.status === 'exported' && (
                  <button type="button" onClick={() => void handleResync(batch.id)} disabled={busy} className="dashboard-secondary-action disabled:opacity-50"><RotateCcw size={15} /> Resync</button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {notice && <p role="status" className="mt-4 text-sm text-slate-700">{notice}</p>}

      <dialog ref={flagsDialog} onClose={() => router.refresh()} className="max-h-[90vh] w-[min(42rem,calc(100%-2rem))] overflow-y-auto border border-slate-300 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/50">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-lg font-bold">Open flags</h2>
          <button type="button" aria-label="Close flags" onClick={() => flagsDialog.current?.close()} className="min-h-10 px-3 text-xl text-slate-500">×</button>
        </div>
        <div className="space-y-4 p-5">
          {openFlags.map((flag) => (
            <article key={flag.id} className="border-b border-slate-200 pb-4 last:border-b-0">
              <p className="text-xs font-semibold uppercase text-emerald-800">{flag.kind === 'row' ? 'Student correction' : 'Missing student'}</p>
              <p className="mt-1 text-sm text-slate-700">{flag.kind === 'row' ? flag.student?.name : flag.proposed_name}</p>
              {flag.comment && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{flag.comment}</p>}
              <form onSubmit={(event) => void handleApply(event, flag.id)} className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium">Name
                  <input name="name" required maxLength={120} defaultValue={flag.kind === 'row' ? flag.student?.name ?? '' : flag.proposed_name ?? ''} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-base" />
                </label>
                <label className="text-sm font-medium">Matric number
                  <input name="matricNo" required maxLength={20} defaultValue={flag.kind === 'row' ? flag.student?.matric_no ?? '' : flag.proposed_matric_no ?? ''} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-base" />
                </label>
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  <button disabled={busy} className="min-h-11 rounded-md bg-emerald-800 px-4 text-sm font-semibold text-white disabled:opacity-50">Apply</button>
                  <button type="button" onClick={() => void handleDismiss(flag.id)} disabled={busy} className="min-h-11 rounded-md border border-slate-300 px-4 text-sm font-semibold disabled:opacity-50">Dismiss</button>
                </div>
              </form>
            </article>
          ))}
          {openFlags.length === 0 && <p className="text-sm text-slate-600">There are no open flags.</p>}
        </div>
      </dialog>
    </section>
  );
}