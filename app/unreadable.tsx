'use client';
import { useRef, useState } from 'react';
import { AlertTriangle, ExternalLink, X } from 'lucide-react';
import { api } from '@/lib/client';
import { Sk } from './skeleton';

type BadFile = { file_name: string; folder_path: string | null; web_view_link: string; parse_notes: string | null };

/** What the file name seems to be missing, so the person knows how to rename it. */
function hints(name: string) {
  const out: string[] = [];
  if (!/^[A-Z]+\d+\./i.test(name)) out.push('No indicator number at the start (like B30.)');
  if (!/\.(0[1-9]|1[0-2])(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\./i.test(name)) out.push('No month (like .01JAN.)');
  return out;
}

/** The "5 unreadable" badge. Click it to see the files. */
export default function Unreadable({ count }: { count: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<BadFile[] | null>(null);
  const [err, setErr] = useState('');

  async function open() {
    dialog.current?.showModal();
    setRows(null); setErr('');
    try { setRows((await api('/api/unreadable')).rows); }
    catch (e) { setErr((e as Error).message); }
  }

  return <>
    <button type="button" onClick={open} aria-haspopup="dialog" title="Show the files with unreadable names"
      className="badge badge-warn cursor-pointer transition hover:brightness-95">
      <AlertTriangle className="mr-1 size-3" />{count} unreadable ›
    </button>

    <dialog ref={dialog} aria-label="Unreadable file names" onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      className="m-auto w-[min(600px,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-line bg-surface p-0 text-left text-ink shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-sm">
      <div className="flex max-h-[80dvh] flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h2 className="text-[15px] font-semibold">Unreadable file names</h2>
            <p className="text-xs text-mute">These files are not counted. Rename them in Drive; the next run picks them up.</p>
          </div>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close"
            className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full bg-subtle text-mute hover:text-ink"><X className="size-4" /></button>
        </div>

        <div className="overflow-y-auto">
          {err ? <p role="alert" className="m-4 rounded-xl bg-bad-bg px-4 py-2.5 text-[13px] text-bad">{err}</p>
            : !rows ? <div role="status" aria-label="Loading" className="space-y-4 p-4">
                {Array.from({ length: Math.min(count, 5) }, (_, n) => <div key={n} className="space-y-1.5"><Sk className="h-3.5 w-3/5" /><Sk className="h-3 w-4/5" /></div>)}
              </div>
            : !rows.length ? <p className="px-6 py-10 text-center text-[13px] text-mute">No unreadable files for your account. The badge counts all offices.</p>
            : <ul className="divide-y divide-line">{rows.map(f => <li key={f.web_view_link}>
                <a href={f.web_view_link} target="_blank" rel="noopener noreferrer"
                  className="flex items-start gap-3 px-4 py-2.5 text-ink no-underline transition-colors hover:bg-subtle hover:no-underline">
                  <span className="min-w-0 flex-1">
                    <span className="block break-all text-[13px] font-medium">{f.file_name}</span>
                    <span className="block text-xs text-mute">{f.folder_path || 'Unknown folder'}</span>
                    <span className="mt-0.5 block text-xs text-warn">{hints(f.file_name).join(' · ') || f.parse_notes}</span>
                  </span>
                  <ExternalLink aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
                </a>
              </li>)}</ul>}
        </div>
      </div>
    </dialog>
  </>;
}