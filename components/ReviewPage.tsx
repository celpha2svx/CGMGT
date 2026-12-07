'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleHelp } from 'lucide-react';

interface ReviewStudent {
  id: string;
  sn: number;
  name: string;
  matricNo: string;
  confirmed: boolean;
}

interface ReviewSnapshot {
  batch: {
    id: string;
    courseCode: string;
    courseTitle: string;
    status: string;
    linkOpen: boolean;
  };
  progress: { confirmed: number; total: number; openFlags: number };
  students: ReviewStudent[];
}

interface ReviewPageProps {
  batchId: string;
}

export function ReviewPage({ batchId }: ReviewPageProps) {
  const missingDialogRef = useRef<HTMLDialogElement>(null);
  const [snapshot, setSnapshot] = useState<ReviewSnapshot | null>(null);
  const [closed, setClosed] = useState(false);
  const [query, setQuery] = useState('');
  const [activeFlag, setActiveFlag] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`/api/review/${batchId}`, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Review list could not be loaded.');
        return (await response.json()) as ReviewSnapshot | { batch: { linkOpen: false }; students: [] };
      })
      .then((data) => {
        if (!active) return;
        if (!data.batch.linkOpen || !('progress' in data)) {
          setClosed(true);
          return;
        }
        setSnapshot(data);
      })
      .catch(() => {
        if (active) setNotice('The review list could not be loaded. Refresh to try again.');
      });
    return () => {
      active = false;
    };
  }, [batchId]);

  const visibleStudents = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return (snapshot?.students ?? []).filter(
      (student) =>
        !normalizedQuery ||
        student.name.toLocaleLowerCase().includes(normalizedQuery) ||
        student.matricNo.toLocaleLowerCase().includes(normalizedQuery),
    );
  }, [query, snapshot]);

  async function sendRequest(path: string, payload: object): Promise<boolean> {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (response.ok) return true;
    const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
    setNotice(
      body?.error?.code === 'RATE_LIMITED'
        ? 'Too many requests. Try again in a few minutes.'
        : body?.error?.code === 'LINK_CLOSED'
          ? 'This list is closed. Please contact your course rep.'
          : 'Your request could not be saved. Please try again.',
    );
    if (body?.error?.code === 'LINK_CLOSED') setClosed(true);
    return false;
  }

  async function confirmStudent(student: ReviewStudent) {
    if (student.confirmed) return;
    setBusy(student.id);
    setNotice('');
    try {
      const succeeded = await sendRequest(`/api/review/${batchId}/confirm`, {
        batchStudentId: student.id,
      });
      if (succeeded) {
        setSnapshot((current) => {
          if (!current) return current;
          return {
            ...current,
            progress: { ...current.progress, confirmed: current.progress.confirmed + 1 },
            students: current.students.map((row) =>
              row.id === student.id ? { ...row, confirmed: true } : row,
            ),
          };
        });
      }
    } catch {
      setNotice('Your confirmation could not be saved. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  async function flagRow(event: React.FormEvent<HTMLFormElement>, studentId: string) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setBusy(studentId);
    setNotice('');
    try {
      const succeeded = await sendRequest(`/api/review/${batchId}/flags`, {
        kind: 'row',
        batchStudentId: studentId,
        comment: String(formData.get('comment') ?? ''),
        website: String(formData.get('website') ?? ''),
      });
      if (succeeded) {
        setActiveFlag(null);
        setNotice('Your correction was sent to the course rep.');
      }
    } catch {
      setNotice('Your correction could not be sent. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  async function reportMissing(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setBusy('missing');
    setNotice('');
    try {
      const succeeded = await sendRequest(`/api/review/${batchId}/flags`, {
        kind: 'missing',
        proposedName: String(formData.get('name') ?? ''),
        proposedMatricNo: String(formData.get('matricNo') ?? ''),
        comment: String(formData.get('comment') ?? ''),
        website: String(formData.get('website') ?? ''),
      });
      if (succeeded) {
        missingDialogRef.current?.close();
        setNotice('Your name was sent to the course rep for review.');
      }
    } catch {
      setNotice('Your report could not be sent. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  if (closed) {
    return <main className="mx-auto max-w-xl px-4 py-16 text-center">
      <h1 className="text-xl font-bold text-slate-950">This list is closed</h1>
      <p className="mt-3 text-base text-slate-600">Please contact your course rep.</p>
    </main>;
  }

  if (!snapshot) {
    return <main className="mx-auto max-w-xl px-4 py-12" aria-live="polite">
      <p className="text-base text-slate-600">{notice || 'Loading review list…'}</p>
    </main>;
  }

  return (
    <main className="review-page mx-auto max-w-2xl px-4 pb-32 pt-6 sm:pb-12 sm:pt-10">
      <header className="border-b border-slate-300 pb-5">
        <p className="text-xs font-semibold uppercase text-emerald-800">Student details review</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-950">{snapshot.batch.courseCode}</h1>
        <p className="mt-1 text-lg text-slate-700">{snapshot.batch.courseTitle}</p>
        <p className="mt-4 text-base text-slate-700">Confirm your name and matric number.</p>
        <div className="mt-5">
          <div className="mb-2 flex justify-between text-sm font-medium text-slate-700">
            <span>{snapshot.progress.confirmed} of {snapshot.progress.total} confirmed</span>
            <span>{snapshot.progress.total ? Math.round((snapshot.progress.confirmed / snapshot.progress.total) * 100) : 0}%</span>
          </div>
          <progress aria-label="Confirmation progress" max={snapshot.progress.total || 1} value={snapshot.progress.confirmed} className="h-2 w-full accent-emerald-800" />
        </div>
        <p className="mt-4 text-sm leading-6 text-slate-600">
          Your name and matric number are shown to members of this class. Do not share this link outside the class.
        </p>
      </header>

      <label className="mt-5 block">
        <span className="sr-only">Search by name or matric number</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or matric number" className="min-h-12 w-full rounded-md border border-slate-300 bg-white px-4 text-base" />
      </label>

      <section aria-label="Students" className="mt-5 space-y-3">
        {visibleStudents.map((student) => (
          <article key={student.id} className="border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase text-slate-500">S/N {student.sn}</p>
            <h2 className="mt-1 break-words text-base font-semibold text-slate-950">{student.name}</h2>
            <p className="mt-1 break-all text-base text-slate-700">{student.matricNo}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={student.confirmed || busy === student.id}
                onClick={() => void confirmStudent(student)}
                className="min-h-11 rounded-md bg-emerald-800 px-4 text-sm font-semibold text-white disabled:bg-emerald-100 disabled:text-emerald-900"
              >
                {student.confirmed ? 'Confirmed' : busy === student.id ? 'Saving…' : 'Confirm'}
              </button>
              <button type="button" onClick={() => setActiveFlag(activeFlag === student.id ? null : student.id)} className="min-h-11 rounded-md border border-slate-300 px-4 text-sm font-semibold text-slate-800">
                Flag details
              </button>
            </div>
            {activeFlag === student.id && (
              <form onSubmit={(event) => void flagRow(event, student.id)} className="mt-4 border-t border-slate-200 pt-4">
                <label className="block text-sm font-medium">What needs correcting?
                  <textarea name="comment" required minLength={3} maxLength={500} rows={3} className="mt-1 w-full rounded-md border border-slate-300 p-3 text-base" />
                </label>
                <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
                <button disabled={busy === student.id} className="mt-3 min-h-11 rounded-md bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">Send correction</button>
              </form>
            )}
          </article>
        ))}
        {visibleStudents.length === 0 && <p className="py-8 text-center text-base text-slate-600">No students match this search.</p>}
      </section>

      <dialog ref={missingDialogRef} className="review-missing-sheet">
        <div className="review-sheet-heading">
          <div>
            <p className="dashboard-eyebrow">Add a correction</p>
            <h2 className="dashboard-section-title">Report a missing name</h2>
          </div>
          <button type="button" aria-label="Close form" onClick={() => missingDialogRef.current?.close()} className="review-sheet-close">×</button>
        </div>
        <form onSubmit={(event) => void reportMissing(event)} className="space-y-3 p-5">
          <label className="block text-sm font-medium">Full name
            <input name="name" required minLength={2} maxLength={120} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-base" />
          </label>
          <label className="block text-sm font-medium">Matric number (optional)
            <input name="matricNo" maxLength={20} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 text-base" />
          </label>
          <label className="block text-sm font-medium">Note (optional)
            <textarea name="comment" maxLength={500} rows={3} className="mt-1 w-full rounded-md border border-slate-300 p-3 text-base" />
          </label>
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
          <button disabled={busy === 'missing'} className="dashboard-primary-action w-full justify-center disabled:opacity-50">
            {busy === 'missing' ? 'Sending...' : 'Send to course rep'}
          </button>
        </form>
      </dialog>
      <div className="review-missing-dock">
        <button type="button" onClick={() => missingDialogRef.current?.showModal()} className="dashboard-secondary-action review-missing-trigger">
          <CircleHelp size={17} /> My name isn&apos;t here
        </button>
      </div>
      {notice && <p role="status" className="mt-5 text-sm text-slate-700">{notice}</p>}
    </main>
  );
}