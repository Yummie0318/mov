'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useSyncStatus } from '../use-sync';
import type { Bar, Counts, Dash, Item } from '@/lib/dashboard';
import { MONTHS, OFFICE_NAMES } from '@/lib/text';
import { useMe } from '../nav';
import { api } from '@/lib/client';
import { Toast } from '../ui';

const folderUrl = (id: string) => `https://drive.google.com/drive/folders/${encodeURIComponent(id)}`;
const pct = (n: number | null) => n == null ? '–' : `${n.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`;

/** One stacked bar: right folder / wrong folder / no MOV / needs review */
function Stack({ c }: { c: Counts }) {
  const seg = (n: number, cls: string, label: string) => n > 0 &&
    <div className={cls} style={{ width: `${n * 100 / c.total}%` }} title={`${label}: ${n}`} />;
  return <div className="flex h-3 w-full overflow-hidden rounded-full bg-subtle">
    {c.total > 0 && <>{seg(c.right, 'bg-accent', 'MOV found, right folder')}{seg(c.misplaced, 'bg-warn', 'Misplaced')}
      {seg(c.noMov, 'bg-bad', 'No MOV')}{seg(c.review, 'bg-line-strong', 'Needs review')}</>}
  </div>;
}

function Bars({ title, rows, active, onPick }: { title: string; rows: Bar[]; active?: string; onPick?: (k: string) => void }) {
  return <section className="card p-4">
    <h2 className="mb-3 text-sm font-semibold">{title}</h2>
    <div className="space-y-2.5">{rows.map(b => {
      const inner = <>
        <span className="w-44 shrink-0 truncate text-left text-[13px]" title={b.name}>{b.name}</span>
        <Stack c={b} />
        <span className="w-24 shrink-0 text-right text-xs tabular-nums text-mute">{pct(b.pct)} · {b.noMov} no MOV</span>
      </>;
      return onPick
        ? <button key={b.key} type="button" onClick={() => onPick(b.key)} aria-pressed={active === b.key}
            className={'flex w-full items-center gap-3 rounded-lg px-1.5 py-1 hover:bg-subtle' + (active === b.key ? ' bg-subtle' : '')}>{inner}</button>
        : <div key={b.key} className="flex w-full items-center gap-3 px-1.5 py-1">{inner}</div>;
    })}</div>
  </section>;
}

function downloadCsv(items: Item[], name: string) {
  const q = (s: unknown) => '"' + String(s ?? '').replace(/"/g, '""') + '"';
  const lines = [['Office', 'Code', 'Indicator', 'Accomplishment', 'Status', 'Remarks', 'Drive folder'].join(','),
    ...items.map(i => [OFFICE_NAMES[i.office_code] || i.office_code, i.code || '', i.text, i.accom, i.status, i.remarks || '',
      i.folder_id ? folderUrl(i.folder_id) : ''].map(q).join(','))];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv' }));
  a.download = name; a.click();
}

export default function DashboardPage() {
  const me = useMe();
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState<number | null>(null);
  const [data, setData] = useState<Dash | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [office, setOffice] = useState('');
  const [toast, setToast] = useState('');

  const load = useCallback((silent = false) => {
    if (!silent) setBusy(true);
    return api(`/api/dashboard?year=${year}${month ? `&month=${month}` : ''}`)
      .then(d => { setData(d); setErr(''); })
      .catch(e => setErr((e as Error).message)).finally(() => setBusy(false));
  }, [year, month]);
  useEffect(() => { load(); }, [load]);

  const sync = useSyncStatus(async () => { await load(true); setToast('Updated from Drive'); setTimeout(() => setToast(''), 2500); });
  const running = sync?.running ?? null;

  const follow = useMemo(() => (data?.followUp || []).filter(i => !office || i.office_code === office), [data, office]);
  const groups = useMemo(() => {
    const g = new Map<string, Item[]>();
    follow.forEach(i => g.set(i.office_code, [...(g.get(i.office_code) || []), i]));
    return [...g.entries()];
  }, [follow]);

  const mName = data?.month ? MONTHS[data.month - 1] : '';
  const idx = data ? data.months.findIndex(m => m.month === data.month) : -1;
  const prev = idx > 0 && data ? data.months[idx - 1] : null;
  const delta = prev && data?.total.pct != null && prev.pct != null ? Math.round((data.total.pct - prev.pct) * 10) / 10 : null;
  const t = data?.total;

  const card = 'card p-4';
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-[28px] font-semibold tracking-tight">Dashboard</h1>
        {me.type !== 'admin' && <span className="badge badge-gray">{me.officeName} only</span>}
        {running && <p role="status" className="rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent print:hidden">n8n is running · numbers update when it finishes</p>}
        <div className="ml-auto flex flex-wrap items-center gap-2 print:hidden">
          <select className="field !h-8 !text-[13px]" aria-label="Month" value={data?.month ?? ''} onChange={e => setMonth(+e.target.value)} disabled={!data?.months.length}>
            {(data?.months || []).map(m => <option key={m.month} value={m.month}>{MONTHS[m.month - 1]}</option>)}
          </select>
          <select className="field !h-8 !text-[13px]" aria-label="Year" value={year} onChange={e => { setYear(+e.target.value); setMonth(null); }}>{[2026, 2027].map(y => <option key={y}>{y}</option>)}</select>
          <button type="button" className="field inline-flex !h-8 cursor-pointer items-center gap-1.5 !px-3 !text-[13px]" onClick={() => window.print()}><Printer className="size-4" /> Print</button>
        </div>
      </div>
      {err && <p className="mb-3 rounded-xl bg-bad-bg px-4 py-2.5 text-[13px] text-bad">{err}</p>}
      {busy && <p className="mb-3 text-xs text-mute" aria-live="polite">Loading…</p>}

      {data && !data.hasReport && <p className="card px-6 py-14 text-center text-[13px] text-mute">No physical report has been uploaded for {year} yet. Upload one in MOV check.</p>}

      {data?.hasReport && t && <>
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className={card}><p className="text-xs text-mute">MOV found</p><p className="text-3xl font-semibold tabular-nums">{pct(t.pct)}</p>
            <p className="text-xs text-mute">{t.found} of {t.found + t.noMov} rows checked · {t.right} in the right folder{delta != null ? ` · ${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)} pts vs ${MONTHS[prev!.month - 1]}` : ''}</p></div>
          <div className={card}><p className="text-xs text-mute">No MOV</p><p className="text-3xl font-semibold tabular-nums text-bad">{t.noMov}</p><p className="text-xs text-mute">rows to follow up with offices</p></div>
          <div className={card}><p className="text-xs text-mute">Misplaced</p><p className="text-3xl font-semibold tabular-nums text-warn">{t.misplaced}</p><p className="text-xs text-mute">found, but saved in another folder</p></div>
          <div className={card}><p className="text-xs text-mute">Needs review</p><p className="text-3xl font-semibold tabular-nums">{t.review}</p>
            <p className="text-xs text-mute">code or folder not known yet · <a href="/">open MOV check</a></p></div>
        </div>

        <div className="mb-4 grid gap-3 lg:grid-cols-2">
          <Bars title="Completion by office (click to filter the list)" rows={data.offices} active={office} onPick={k => setOffice(o => o === k ? '' : k)} />
          <Bars title="Completion by program" rows={data.programs} />
        </div>

        <section className={card + ' mb-4'}>
          <h2 className="mb-3 text-sm font-semibold">MOV found, by month</h2>
          <div className="flex h-32 items-end gap-3">{data.months.map(m => <button key={m.month} type="button" onClick={() => setMonth(m.month)}
            className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${MONTHS[m.month - 1]}: ${pct(m.pct)} (${m.noMov} no MOV)`}>
            <span className="text-[11px] tabular-nums text-mute">{pct(m.pct)}</span>
            <span className={'w-full max-w-14 rounded-t ' + (m.month === data.month ? 'bg-accent' : 'bg-line-strong')} style={{ height: `${Math.max(m.pct ?? 0, 2) * 0.8}%` }} />
            <span className="text-[11px] text-mute">{MONTHS[m.month - 1].slice(0, 3)}</span></button>)}</div>
        </section>

        <section className={card + ' mb-4'}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">Follow-up list: rows with no MOV{office ? ` · ${OFFICE_NAMES[office]}` : ''} ({follow.length})</h2>
            {office && <button type="button" className="badge print:hidden" onClick={() => setOffice('')}>Show all offices ✕</button>}
            <button type="button" className="field ml-auto inline-flex !h-8 cursor-pointer items-center gap-1.5 !px-3 !text-[13px] disabled:cursor-not-allowed disabled:opacity-50 print:hidden" disabled={!follow.length}
              onClick={() => downloadCsv(follow, `No_MOV_${mName}_${data.year}${office ? '_' + office : ''}.csv`)}><Download className="size-4" /> Download CSV</button>
          </div>
          {follow.length ? <div className="overflow-x-auto"><table className="w-full min-w-[640px] border-separate border-spacing-0 text-[13px]">
            <thead><tr>{['Code', 'Indicator', 'Accom.', 'Remarks'].map(h => <th key={h} className="border-b border-line px-2 py-1.5 text-left text-xs font-medium text-mute">{h}</th>)}</tr></thead>
            <tbody>{groups.map(([code, items]) => <FragmentRows key={code} code={code} items={items} />)}</tbody>
          </table></div> : <p className="py-6 text-center text-[13px] text-mute">No rows without a MOV{office ? ' for this office' : ''}.</p>}
        </section>

        <section className={card + ' print:hidden'}>
          <h2 className="mb-1 text-sm font-semibold">Review queue ({data.review.length})</h2>
          <p className="mb-3 text-xs text-mute">Rows the app cannot call found or missing yet. Fix them in <a href="/">MOV check</a>.</p>
          {data.review.length ? <ul className="divide-y divide-line text-[13px]">{data.review.map(i => <li key={i.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2">
            <span className={'badge ' + (i.status === 'Misplaced' ? 'badge-warn' : '')}>{i.status}</span>
            <span className="text-mute">{OFFICE_NAMES[i.office_code] || i.office_code}</span>
            <span>{i.code ? <b className="mr-1.5">{i.code}</b> : null}{i.text || '(no wording)'}</span>
            {i.status === 'Misplaced' && i.files.map(f => <span key={f.url} className="w-full pl-1 text-xs text-mute"><a href={f.url} target="_blank" rel="noopener noreferrer">{f.name}</a> saved in {f.path || 'an unknown folder'}</span>)}
            {i.status === 'Code unknown' && i.suggestions[0] && <span className="w-full pl-1 text-xs text-mute">Suggestion: {i.suggestions[0].name}</span>}
          </li>)}</ul> : <p className="py-4 text-center text-[13px] text-mute">Nothing to review.</p>}
        </section>

        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-mute">
          <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded bg-accent" />MOV found, right folder</span>
          <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded bg-warn" />Misplaced</span>
          <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded bg-bad" />No MOV</span>
          <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded bg-line-strong" />Needs review</span>
          <span>The percentage counts only the rows that could be checked.</span>
        </div>
      </>}
      {toast && <Toast>{toast}</Toast>}
    </>
  );
}

function FragmentRows({ code, items }: { code: string; items: Item[] }) {
  return <>
    <tr><td colSpan={4} className="bg-subtle px-2 py-1.5 text-xs font-semibold">{OFFICE_NAMES[code] || code} · {items.length}</td></tr>
    {items.map(i => <tr key={i.id} className="align-top">
      <td className="whitespace-nowrap border-b border-line px-2 py-1.5">{i.code
        ? (i.folder_id ? <a href={folderUrl(i.folder_id)} target="_blank" rel="noopener noreferrer" title={`Open the ${i.code} folder in Drive`} className="font-semibold">{i.code}</a> : <b>{i.code}</b>)
        : ''}</td>
      <td className="border-b border-line px-2 py-1.5">{i.text || '(no wording)'}{i.note ? <span className="block text-[11px] text-mute">{i.note}</span> : null}</td>
      <td className="whitespace-nowrap border-b border-line px-2 py-1.5 text-right tabular-nums">{i.accom.toLocaleString('en-US', { maximumFractionDigits: 2 })}</td>
      <td className="border-b border-line px-2 py-1.5 text-mute">{i.remarks || ''}</td>
    </tr>)}
  </>;
}