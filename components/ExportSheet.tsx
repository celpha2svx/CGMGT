'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { markBatchExported } from '@/app/actions/batches';
import type { ExportFormat } from '@/lib/export/filename';

interface ExportSheetProps {
  batchId: string;
}

export function ExportSheet({ batchId }: ExportSheetProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [format, setFormat] = useState<ExportFormat>('docx');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function download() {
    setBusy(true);
    setNotice('');
    try {
      const response = await fetch(`/api/batches/${batchId}/export?format=${format}`);
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
        setNotice(body?.error?.code === 'BATCH_NOT_READY'
          ? 'Unlock the batch first.'
          : 'The file could not be generated. Try again.');
        return;
      }

      const file = await response.blob();
      const objectUrl = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1]
        ?? `score-sheet.${format}`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

      const marked = await markBatchExported({ batchId, format });
      if (!marked.ok) {
        setNotice(marked.error);
        return;
      }
      setNotice('Marked as exported. Re-download is available any time.');
      router.refresh();
    } catch {
      setNotice('The file could not be downloaded. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => { setNotice(''); dialogRef.current?.showModal(); }} className="min-h-11 rounded-md bg-emerald-800 px-3 text-sm font-semibold text-white">Export sheet</button>
      <dialog ref={dialogRef} className="w-[min(28rem,calc(100%-2rem))] border border-slate-300 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/50">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-lg font-bold">Export score sheet</h2>
          <button type="button" aria-label="Close export dialog" onClick={() => dialogRef.current?.close()} className="min-h-10 px-3 text-xl text-slate-500">×</button>
        </div>
        <div className="space-y-4 p-5">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">File format</legend>
            <div className="flex gap-2">
              {(['docx', 'xlsx'] as const).map((value) => (
                <label key={value} className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 border px-3 text-sm font-semibold ${format === value ? 'border-emerald-900 bg-emerald-50 text-emerald-950' : 'border-slate-300'}`}>
                  <input type="radio" name="format" value={value} checked={format === value} onChange={() => setFormat(value)} />
                  {value === 'docx' ? 'Word (.docx)' : 'Excel (.xlsx)'}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="text-sm leading-6 text-slate-600">Roster changes do not change this batch. Use Resync to create a new batch with updated details.</p>
          <button type="button" onClick={() => void download()} disabled={busy} className="min-h-11 w-full rounded-md bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Preparing file...' : 'Download'}</button>
          {notice && <p role="status" className="text-sm text-slate-700">{notice}</p>}
        </div>
      </dialog>
    </>
  );
}