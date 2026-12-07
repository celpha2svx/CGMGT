'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { addOneOffStudent, createBatch } from '@/app/actions/batches';
import type { StaffRole } from '@/lib/supabase/types';
import { normalizeMatric } from '@/lib/matric';

interface RosterStudent {
  id: string;
  sort_key: number;
  name: string;
  matric_no: string;
  is_default: boolean;
}

interface BatchPrepProps {
  students: RosterStudent[];
  role: StaffRole;
}

export function BatchPrep({ students: initialStudents, role }: BatchPrepProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [addedStudents, setAddedStudents] = useState<RosterStudent[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [courseCode, setCourseCode] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [name, setName] = useState('');
  const [matricNo, setMatricNo] = useState('');
  const [notice, setNotice] = useState('');
  const [reviewUrl, setReviewUrl] = useState('');
  const [busy, setBusy] = useState(false);

  const students = [
    ...initialStudents,
    ...addedStudents.filter((added) => !initialStudents.some((student) => student.id === added.id)),
  ];

  if (role !== 'rep') return null;

  function openDialog() {
    setSelectedIds(students.filter((student) => student.is_default).map((student) => student.id));
    setCourseCode('');
    setCourseTitle('');
    setNotice('');
    setReviewUrl('');
    dialogRef.current?.showModal();
  }

  function toggleStudent(id: string) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((studentId) => studentId !== id) : [...current, id],
    );
  }

  async function handleAddOneOff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      const result = await addOneOffStudent({ name, matricNo: normalizeMatric(matricNo) });
      if (!result.ok) {
        setNotice(result.error);
        return;
      }
      setAddedStudents((current) => [...current, result.student]);
      setSelectedIds((current) => [...current, result.student.id]);
      setName('');
      setMatricNo('');
      setNotice('Added to outstanding students and selected for this batch.');
      router.refresh();
    } catch {
      setNotice('The student could not be added. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      const result = await createBatch({ courseCode, courseTitle, studentIds: selectedIds });
      if (!result.ok) {
        setNotice(result.error);
        return;
      }
      setReviewUrl(`${window.location.origin}/review/${result.batchId}`);
      setNotice('Review link created.');
      router.refresh();
    } catch {
      setNotice('The review batch could not be created. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function copyReviewLink() {
    try {
      await navigator.clipboard.writeText(reviewUrl);
      setNotice('Review link copied.');
    } catch {
      setNotice('Copy failed. Select and copy the link below.');
    }
  }

  function renderStudents(pool: boolean) {
    const poolStudents = students.filter((student) => student.is_default === pool);
    return (
      <fieldset className="space-y-1">
        <legend className="mb-2 text-sm font-semibold text-slate-800">
          {pool ? 'Base students' : 'Outstanding students'}
        </legend>
        {poolStudents.map((student) => (
          <label key={student.id} className="flex min-h-11 items-center gap-3 border-b border-slate-100 py-2 text-sm">
            <input
              type="checkbox"
              checked={selectedIds.includes(student.id)}
              onChange={() => toggleStudent(student.id)}
              className="size-4 shrink-0 accent-emerald-800"
            />
            <span className="min-w-0 flex-1">{student.name}</span>
            <span className="break-all text-xs text-slate-500">{student.matric_no}</span>
          </label>
        ))}
        {poolStudents.length === 0 && <p className="py-2 text-sm text-slate-500">No students in this pool.</p>}
      </fieldset>
    );
  }

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 border-y border-slate-200 py-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Review batch</h2>
        <p className="mt-1 text-sm text-slate-600">Prepare a course list for student verification.</p>
      </div>
      <button type="button" onClick={openDialog} className="min-h-11 rounded-md bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900">
        Create review link
      </button>

      <dialog
        ref={dialogRef}
        onCancel={() => setReviewUrl('')}
        onClose={() => setReviewUrl('')}
        className="max-h-[90vh] w-[min(48rem,calc(100%-2rem))] overflow-y-auto border border-slate-300 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/50"
      >
        <div className="border-b border-slate-200 px-5 py-4 sm:px-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase text-emerald-800">Course setup</p>
              <h2 className="mt-1 text-xl font-bold">Create review batch</h2>
            </div>
            <button type="button" aria-label="Close dialog" onClick={() => dialogRef.current?.close()} className="min-h-10 px-3 text-xl text-slate-500 hover:text-slate-900">×</button>
          </div>
        </div>
        <div className="space-y-5 px-5 py-5 sm:px-7">
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">Course code
              <input value={courseCode} onChange={(event) => setCourseCode(event.target.value)} maxLength={40} required className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-base" />
            </label>
            <label className="text-sm font-medium">Course title
              <input value={courseTitle} onChange={(event) => setCourseTitle(event.target.value)} maxLength={200} required className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-base" />
            </label>
            <div className="sm:col-span-2">
              <p className="mb-3 text-sm text-slate-600">{selectedIds.length} students selected</p>
              <div className="max-h-64 space-y-5 overflow-y-auto border-y border-slate-200 py-3">
                {renderStudents(true)}
                {renderStudents(false)}
              </div>
            </div>
            <button type="submit" disabled={busy || selectedIds.length === 0 || Boolean(reviewUrl)} className="min-h-11 rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 sm:col-span-2">
              {busy ? 'Creating...' : 'Create batch'}
            </button>
          </form>

          {!reviewUrl && (
            <form onSubmit={handleAddOneOff} className="grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <label className="text-sm font-medium">Add one-off student
                <input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-base" />
              </label>
              <label className="text-sm font-medium">Matric number
                <input value={matricNo} onChange={(event) => setMatricNo(event.target.value)} maxLength={20} required className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-base" />
              </label>
              <button disabled={busy} className="min-h-11 rounded-md border border-slate-300 px-3 text-sm font-semibold disabled:opacity-50">Add student</button>
            </form>
          )}

          {reviewUrl && (
            <div className="space-y-3 border-t border-slate-200 pt-4">
              <label className="block text-sm font-medium">Review link
                <input readOnly value={reviewUrl} onFocus={(event) => event.currentTarget.select()} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-base" />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void copyReviewLink()} className="min-h-11 rounded-md bg-emerald-800 px-4 text-sm font-semibold text-white">Copy link</button>
                <a href={reviewUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-md border border-slate-300 px-4 text-sm font-semibold">Open review page</a>
              </div>
            </div>
          )}
          {notice && <p role="status" className="text-sm text-slate-700">{notice}</p>}
        </div>
      </dialog>
    </section>
  );
}