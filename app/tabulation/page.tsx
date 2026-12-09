'use client';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useSyncStatus } from '../use-sync';
import type { Tabulation } from '@/lib/tabulation';
import { MONTHS, OFFICE_TABS } from '@/lib/text';
import { api } from '@/lib/client';
import { Toast } from '../ui';
import { TabulationSkeleton } from '../skeleton';
import { allowedTabs, useMe } from '../nav';

const f = (n: number | null | undefined) => n == null ? '' : n.toLocaleString('en-US', { maximumFractionDigits: 2 });

/**
 * Total of the months. If every month that has a figure has the SAME figure, the indicator is a
 * continuing one and the figure is counted once (2, 2, 2 ... = 2). Otherwise the months are added up.
 */
function total(vals: (number | null | undefined)[]): { value: number | null; continuing: boolean } {
  const v = vals.filter((x): x is number => x != null);
  if (!v.length) return { value: null, continuing: false };
  if (v.length > 1 && v.every(x => x === v[0])) return { value: v[0], continuing: true };
  return { value: Math.round(v.reduce((a, b) => a + b, 0) * 100) / 100, continuing: false };
}

const TH = 'sticky top-0 z-[1] h-9 border-b border-r border-line bg-subtle px-2 py-1.5 text-center text-xs font-semibold whitespace-nowrap';
const TD = 'border-b border-r border-line px-2 py-1 whitespace-nowrap';
const GL = ' border-l border-l-line-strong'; // first column of each month group
const HOVER = ' group-hover/row:bg-subtle';      // row highlight under the pointer

// Fixed widths (px): TARGET, ACCOMPLISH and MOV are all the same width. A long MOV file name
// wraps to two lines at most (the rest is cut with "…") and shows in full when you hover it.
const W = { col: 96 };   // the Indicator column width is --ind on the table
const MONTHS_W = 13 * 3 * W.col;          // 12 months + TOTAL, 3 columns each

/**
 * An indicator as the page uses it. `folder_id` is the Google Drive ID of the code folder
 * (indicators.drive_folder_id in Neon). It is optional here, so the page still compiles and
 * works (without links) until the API sends it.
 */
type Ind = Tabulation['indicators'][number] & { folder_id?: string | null };

/** Wraps the parts of `text` that match the search words in <mark>. */
function Hl({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>;
  const re = new RegExp('(' + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'ig');
  return <>{text.split(re).map((part, i) => i % 2 ? <mark key={i} className="rounded bg-warn-bg px-0.5 text-inherit">{part}</mark> : part)}</>;
}

export default function TabulationPage() {
  const [year, setYear] = useState(2026);
  const [data, setData] = useState<Tabulation | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [program, setProgram] = useState(1);
  const me = useMe();
  const tabs = allowedTabs(me, OFFICE_TABS);           // a CENRO user only has their own office
  const [office, setOffice] = useState(me.office ?? 'PCAG');

  const [toast, setToast] = useState('');
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  // press / to jump to the search box
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== '/' || (e.target as HTMLElement).closest('input, textarea, select, [contenteditable=true]')) return;
      e.preventDefault(); searchRef.current?.focus();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  // silent = refresh in the background without the "Loading…" flash
  const load = useCallback((silent = false) => {
    if (!silent) setBusy(true);
    return api(`/api/tabulation?year=${year}`).then(d => { setData(d); setErr(''); })
      .catch(e => setErr((e as Error).message)).finally(() => setBusy(false));
  }, [year]);
  useEffect(() => { load(); }, [load]);

  // live n8n status; refresh the table quietly when a run finishes
  const sync = useSyncStatus(async () => {
    await load(true);
    setToast('Updated from Drive'); setTimeout(() => setToast(''), 2500);
  });
  const running = sync?.running ?? null;

  // Codes that have at least one record (target, accomplish or MOV file) in any month
  // for the selected office. Indicators without any record are not shown in the table.
  const withData = useMemo(() => {
    const s = new Set<string>();
    for (const [key, c] of Object.entries(data?.cells || {})) {
      const [code, off] = key.split('|');
      if (off === office && (c.target != null || c.accomplish != null || c.movs.length)) s.add(code);
    }
    return s;
  }, [data, office]);

  // With a search typed the whole list is searched (every program); otherwise the chosen program is shown.
  const words = useMemo(() => search.trim().toLowerCase().split(/\s+/).filter(Boolean), [search]);
  const rows = useMemo(() => ((data?.indicators || []) as Ind[]).filter(i => withData.has(i.code) && (words.length
    ? words.every(w => `${i.code} ${i.name}`.toLowerCase().includes(w))
    : i.program_id === program)), [data, program, words, withData]);
  const programName = (id: number) => data?.programs.find(p => p.id === id)?.name || '';
  const thisMonth = year === new Date().getFullYear() ? new Date().getMonth() : -1;
  const officeLabel = OFFICE_TABS.find(t => t.code === office)?.label || office;
  const loading = busy || (!data && !err);   // first load, or another year was picked

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="text-[22px] font-semibold tracking-tight">Tabulation</h1>
        {running && <p role="status" className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent">
          <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60 motion-reduce:animate-none" /><span className="relative inline-flex size-2 rounded-full bg-accent" /></span>
          n8n is running · table updates when it finishes</p>}
        {!!data?.unknownRows && <a href="/" className="badge badge-warn no-underline hover:no-underline" title="Set the code for these rows in MOV check">{data.unknownRows} rows need a code</a>}
        <div className="seg ml-auto max-w-full overflow-x-auto" role="group" aria-label="Office">
          {tabs.map(t => <button key={t.code} className="seg-item !h-7 !px-3 !text-xs" aria-pressed={office === t.code} onClick={() => setOffice(t.code)}>{t.label}</button>)}
        </div>
      </div>

      {err && <p role="alert" className="mb-3 rounded-xl bg-bad-bg px-4 py-2.5 text-[13px] text-bad">{err}</p>}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-mute" />
          <input ref={searchRef} className="field !h-8 w-full !pl-9 !pr-14 !text-[13px]" type="text" value={search} onChange={e => setSearch(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') { setSearch(''); e.currentTarget.blur(); } }}
            placeholder="Search indicator or code" aria-label="Search indicator or code" />
          {search
            ? <button type="button" onClick={() => { setSearch(''); searchRef.current?.focus(); }} aria-label="Clear search" className="absolute right-2 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-full text-mute hover:bg-subtle hover:text-ink"><X className="size-3.5" /></button>
            : <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-line px-1.5 text-[11px] text-mute">/</kbd>}
        </div>
        <select className="field !h-8 min-w-0 flex-1 !text-[13px] sm:max-w-sm" aria-label="Program" value={program} onChange={e => setProgram(+e.target.value)} disabled={!data || !!words.length}
          title={words.length ? 'Searching all programs' : undefined}>
          {(data?.programs || []).map(p => <option key={p.id} value={p.id}>{p.id}. {p.name}</option>)}
        </select>
        <select className="field !h-8 !text-[13px]" aria-label="Year" value={year} onChange={e => setYear(+e.target.value)}>{[2026, 2027].map(y => <option key={y}>{y}</option>)}</select>
      </div>
      {!!words.length && !loading && data && <p className="mb-2 text-xs text-mute" aria-live="polite">{rows.length} {rows.length === 1 ? 'indicator' : 'indicators'} found in all programs</p>}

      {loading && <TabulationSkeleton />}

      {!loading && data && <>
        <div className="card max-h-[75dvh] min-h-40 overflow-auto lg:max-h-none">
          {rows.length ? <table className="table-fixed border-separate border-spacing-0 text-[13px] tabular-nums [--ind:180px] md:[--ind:280px]" style={{ width: `calc(var(--ind) + ${MONTHS_W}px)` }}>
            <colgroup>
              <col style={{ width: 'var(--ind)' }} />
              {Array.from({ length: 13 * 3 }, (_, n) => <col key={n} style={{ width: W.col }} />)}
            </colgroup>
            <thead>
              <tr><th rowSpan={2} className={TH + ' text-left md:left-0 md:z-[3]'}>Indicator — {officeLabel}</th>
                {MONTHS.map((m, k) => <th key={m} colSpan={3} className={TH + GL + (k === thisMonth ? ' !text-accent' : '')}>{m.toUpperCase()}</th>)}
                <th colSpan={3} className={TH + GL}>TOTAL</th></tr>
              <tr>{MONTHS.map(m => <Fragment key={m}><th className={TH + ' !top-9 font-medium text-mute' + GL}>TARGET</th><th className={TH + ' !top-9 font-medium text-mute'}>ACCOMPLISH</th><th className={TH + ' !top-9 font-medium text-mute'}>MOV</th></Fragment>)}
                <th className={TH + ' !top-9 font-medium text-mute' + GL}>TARGET</th><th className={TH + ' !top-9 font-medium text-mute'}>ACCOMPLISH</th><th className={TH + ' !top-9 font-medium text-mute'}>MOV (files)</th></tr>
            </thead>
            <tbody>{rows.map(i => {
              const cs = MONTHS.map((_, k) => data.cells[`${i.code}|${office}|${k + 1}`]);
              const tt = total(cs.map(c => c?.target)), ta = total(cs.map(c => c?.accomplish));
              const files = cs.reduce((n, c) => n + (c?.movs.length || 0), 0);
              // code badge + name; a link to the Drive folder when the folder ID is known
              const label = <>
                <span className="mr-1.5 rounded bg-subtle px-1.5 py-px align-middle text-[11px] font-semibold text-mute"><Hl text={i.code} words={words} /></span>
                <Hl text={i.name} words={words} />
              </>;
              return <tr key={i.code} className="group/row">
                <td className={TD + ' bg-surface !whitespace-normal font-medium md:sticky md:left-0 md:z-[1]' + HOVER}>
                  {i.folder_id
                    ? <a href={`https://drive.google.com/drive/folders/${encodeURIComponent(i.folder_id)}`} target="_blank" rel="noopener noreferrer"
                        title={`Open the ${i.code} folder in Drive`}
                        className="text-inherit no-underline hover:text-accent hover:underline">{label}</a>
                    : label}
                  {!!words.length && <span className="mt-0.5 block text-[11px] font-normal text-mute">{i.program_id}. {programName(i.program_id)}</span>}
                </td>
                {MONTHS.map((m, k) => {
                  const c = cs[k];
                  const missing = !!c && !!c.target && !c.movs.length;
                  const differs = !!c && c.target !== null && c.accomplish !== null && c.target !== c.accomplish;
                  return <Fragment key={m}>
                    <td className={TD + ' text-center' + GL + HOVER}>{f(c?.target)}</td>
                    <td className={TD + ' text-center' + (differs ? ' bg-warn-bg font-semibold text-warn' : HOVER)} title={differs ? 'Differs from the target in the physical report' : undefined}>
                      {f(c?.accomplish)}</td>
                    <td className={TD + ' overflow-hidden' + (missing ? ' bg-bad-bg' : HOVER)}>
                      {c?.movs.map(v => <a key={v.url} href={v.url} target="_blank" rel="noopener" className="block break-all text-[11px] leading-snug line-clamp-2"
                        title={(v.misplaced ? 'Saved in the wrong folder: ' : '') + v.name}>{v.misplaced ? '⚠ ' : ''}{v.name}</a>)}
                    </td>
                  </Fragment>;
                })}
                <td className={TD + ' bg-subtle text-center font-semibold' + GL} title={tt.continuing ? 'Same figure every month: counted once' : undefined}>{f(tt.value)}{tt.continuing ? ' ↻' : ''}</td>
                <td className={TD + ' bg-subtle text-center font-semibold'} title={ta.continuing ? 'Same figure every month: counted once' : undefined}>{f(ta.value)}{ta.continuing ? ' ↻' : ''}</td>
                <td className={TD + ' bg-subtle text-center font-semibold'}>{files || ''}</td>
              </tr>; })}</tbody>
          </table> : <p className="px-6 py-14 text-center text-[13px] text-mute">{words.length ? <>No indicator matches “{search}”.</> : `No records for this program in ${year}.`}</p>}
        </div>

        <div className="mt-2 flex shrink-0 flex-wrap gap-x-4 gap-y-1 px-1 text-[11px] text-mute">
          <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-bad-bg ring-1 ring-bad/30" />No MOV file yet</span>
          <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-warn-bg ring-1 ring-warn/30" />Differs from target</span>
          <span>↻ counted once</span>
          <span>⚠ wrong folder</span>
          <span>Hover a long MOV name to see all of it</span>
          <span>Click an indicator to open its Drive folder</span>
        </div>
      </>}
      {toast && <Toast>{toast}</Toast>}
    </>
  );
}
