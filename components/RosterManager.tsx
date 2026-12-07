'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  addStudent,
  archiveStudent,
  setStudentDefault,
  updateStudent,
} from '@/app/actions/roster';
import { getMatricFormatWarning, normalizeMatric } from '@/lib/matric';

interface RosterStudent {
  id: string;
  sort_key: number;
  name: string;
  matric_no: string;
  is_default: boolean;
}

interface RosterManagerProps {
  students: RosterStudent[];
}

export function RosterManager({ students }: RosterManagerProps) {
  const router = useRouter();
  const [view, setView] = useState<'base' | 'outstanding'>('base');
  const [query, setQuery] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [matricNo, setMatricNo] = useState('');
  const [isDefault, setIsDefault] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const baseCount = students.filter((student) => student.is_default).length;
  const outstandingCount = students.length - baseCount;
  const rosterOrder = students.filter((student) => student.is_default === (view === 'base'));
  const rosterPositionById = new Map(
    rosterOrder.map((student, index) => [student.id, index + 1]),
  );
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleStudents = rosterOrder.filter(
    (student) =>
      !normalizedQuery ||
      student.name.toLocaleLowerCase().includes(normalizedQuery) ||
      student.matric_no.toLocaleLowerCase().includes(normalizedQuery),
  );

  async function completeAction(action: Promise<{ ok: boolean; error?: string }>) {
    setBusy(true);
    setNotice(null);
    try {
      const result = await action;
      if (!result.ok) {
        setNotice(result.error ?? 'The roster could not be updated.');
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setNotice('The roster could not be updated. Please try again.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const succeeded = await completeAction(addStudent({ name, matricNo, isDefault }));
    if (succeeded) {
      setName('');
      setMatricNo('');
      setIsDefault(true);
      setAdding(false);
      setNotice('Student added.');
    }
  }

  async function handleUpdate(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    if (await completeAction(updateStudent({ id, name, matricNo }))) {
      setEditingId(null);
      setNotice('Student updated.');
    }
  }

  async function handleArchive(student: RosterStudent) {
    if (!window.confirm(`Archive ${student.name}? This keeps existing batch history intact.`)) return;
    if (await completeAction(archiveStudent(student.id))) setNotice('Student archived.');
  }

  async function togglePool(student: RosterStudent) {
    if (
      await completeAction(
        setStudentDefault({ id: student.id, isDefault: !student.is_default }),
      )
    ) {
      setNotice(student.is_default ? 'Moved to outstanding students.' : 'Added to base roster.');
    }
  }

  function startEditing(student: RosterStudent) {
    setEditingId(student.id);
    setName(student.name);
    setMatricNo(student.matric_no);
    setNotice(null);
  }

  function studentFields(id?: string) {
    return (
      <>
        <label className="block text-sm font-medium text-slate-700" htmlFor={`${id ?? 'new'}-name`}>
          Name
        </label>
        <input
          id={`${id ?? 'new'}-name`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={120}
          required
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-base"
        />
        <label className="mt-3 block text-sm font-medium text-slate-700" htmlFor={`${id ?? 'new'}-matric`}>
          Matric number
        </label>
        <input
          id={`${id ?? 'new'}-matric`}
          value={matricNo}
          onChange={(event) => setMatricNo(event.target.value)}
          onBlur={() => setMatricNo(normalizeMatric(matricNo))}
          maxLength={20}
          required
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-base"
        />
        {getMatricFormatWarning(matricNo) && (
          <p className="mt-1 text-xs text-amber-800">{getMatricFormatWarning(matricNo)}</p>
        )}
      </>
    );
  }

  function renderStudent(student: RosterStudent, index: number) {
    const isEditing = editingId === student.id;
    return (
      <div
        key={student.id}
        className="grid gap-3 border-b border-slate-200 px-4 py-3 last:border-b-0 sm:grid-cols-[4rem_minmax(0,1fr)_12rem_12rem] sm:items-center"
      >
        <div className="text-sm tabular-nums text-slate-500">
          <span className="sm:hidden">S/N </span>{rosterPositionById.get(student.id) ?? index + 1}
        </div>
        {isEditing ? (
          <form onSubmit={(event) => handleUpdate(event, student.id)} className="sm:col-span-3">
            {studentFields(student.id)}
            <div className="mt-3 flex flex-wrap gap-2">
              <button disabled={busy} className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Save</button>
              <button type="button" onClick={() => setEditingId(null)} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium">Cancel</button>
            </div>
          </form>
        ) : (
          <>
            <div className="min-w-0">
              <div className="font-medium text-slate-900">{student.name}</div>
              <div className="text-sm text-slate-500 sm:hidden">{student.matric_no}</div>
            </div>
            <div className="hidden break-all text-sm text-slate-700 sm:block">{student.matric_no}</div>
            {editMode ? (
              <div className="flex flex-wrap gap-2 sm:justify-end">
                <button onClick={() => startEditing(student)} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50">Edit</button>
                <button onClick={() => void togglePool(student)} disabled={busy} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50">
                  {student.is_default ? 'Move to outstanding' : 'Add to base'}
                </button>
                <button onClick={() => void handleArchive(student)} disabled={busy} className="rounded-md border border-red-200 px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-50 disabled:opacity-50">Archive</button>
              </div>
            ) : <span className="hidden sm:block" />}
          </>
        )}
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-300 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Course records</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-950">Student roster</h1>
          <p className="mt-1 text-sm text-slate-600">Base: {baseCount} students · Outstanding: {outstandingCount}</p>
        </div>
        <button
          type="button"
          aria-pressed={editMode}
          onClick={() => { setEditMode(!editMode); setAdding(false); setEditingId(null); }}
          className={`min-h-11 rounded-md border px-4 py-2 text-sm font-semibold ${editMode ? 'border-emerald-900 bg-emerald-900 text-white' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'}`}
        >
          {editMode ? 'Done editing' : 'Edit roster'}
        </button>
      </header>

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button onClick={() => setView('base')} aria-pressed={view === 'base'} className={`border-b-2 px-3 py-2 text-sm font-semibold ${view === 'base' ? 'border-emerald-800 text-emerald-900' : 'border-transparent text-slate-600'}`}>
          Base ({baseCount})
        </button>
        <button onClick={() => setView('outstanding')} aria-pressed={view === 'outstanding'} className={`border-b-2 px-3 py-2 text-sm font-semibold ${view === 'outstanding' ? 'border-emerald-800 text-emerald-900' : 'border-transparent text-slate-600'}`}>
          Outstanding ({outstandingCount})
        </button>
        <label className="ml-auto min-w-56 flex-1 sm:max-w-sm">
          <span className="sr-only">Search by name or matric number</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or matric number" className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base" />
        </label>
        {editMode && (
          <button onClick={() => { setAdding(!adding); setName(''); setMatricNo(''); setIsDefault(view === 'base'); }} className="min-h-10 rounded-md bg-emerald-800 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-900">
            Add student
          </button>
        )}
      </div>

      {notice && <p role="status" className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">{notice}</p>}

      {adding && (
        <form onSubmit={handleAdd} className="max-w-xl border-b border-slate-300 pb-5">
          <h2 className="mb-3 text-lg font-semibold text-slate-900">Add student</h2>
          {studentFields()}
          <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={isDefault} onChange={(event) => setIsDefault(event.target.checked)} className="size-4 accent-emerald-800" />
            Add to base roster
          </label>
          <div className="mt-4 flex gap-2">
            <button disabled={busy} className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Save student</button>
            <button type="button" onClick={() => setAdding(false)} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium">Cancel</button>
          </div>
        </form>
      )}

      <div className="overflow-hidden border-y border-slate-200 bg-white">
        <div className="hidden grid-cols-[4rem_minmax(0,1fr)_12rem_12rem] gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold uppercase text-slate-600 sm:grid">
          <span>S/N</span><span>Name</span><span>Matric number</span><span className="text-right">Actions</span>
        </div>
        {visibleStudents.map((student, index) => renderStudent(student, index))}
        {visibleStudents.length === 0 && (
          <p className="px-4 py-10 text-center text-sm text-slate-600">
            {students.length === 0 ? 'No students in the roster yet.' : 'No students match this search.'}
            {editMode && students.length === 0 ? ' Use Add student to begin.' : ''}
          </p>
        )}
      </div>
    </section>
  );
}