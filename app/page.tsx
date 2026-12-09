'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSyncStatus } from './use-sync';
import type { CheckRow, Indicator } from '@/lib/check';
import { MONTHS, OFFICE_NAMES, OFFICE_TABS } from '@/lib/text';
import { api, fmt, who } from '@/lib/client';
import { AlertTriangle, CheckCircle2, Download, Lightbulb, LoaderCircle, Upload } from 'lucide-react';
import { allowedTabs, useMe } from './nav';
import { Toast, badgeClass } from './ui';
import Unreadable from './unreadable';
import { CheckSkeleton } from './skeleton';

const PROBLEMS = ['No MOV', 'Code unknown', 'Misplaced', 'No folder yet'];
const CHIPS = ['No MOV', 'Code unknown', 'Misplaced', 'No folder yet', 'Complete', 'Manual link', 'Ignored'];

type CheckData = {
  period: { file_name: string | null; row_count: number; imported_at: string; uploaded_by: string | null } | null;
  lastRun: { finished_at: string; cag_files: number; unparsed_files: number } | null;
  indicators: Indicator[]; rows: CheckRow[]; counts: Record<string, number>; error?: string;
};

export default function CheckPage() {
  const now = new Date();
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [data, setData] = useState<CheckData | null>(null);
  const [filter, setFilter] = useState('problem');
  const me = useMe();
  const admin = me.type === 'admin';
  const tabs = allowedTabs(me, OFFICE_TABS);           // a CENRO user only has their own office
  const [office, setOffice] = useState(me.office ?? 'PCAG');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(''), 2500); };

  // The skeleton shows only until the picked month arrives. Reloading the same month
  // (after a save or a Drive update) keeps the rows on screen, so nothing typed is lost.
  const period = `${year}-${month}`;
  const [shownPeriod, setShownPeriod] = useState('');
  const loading = shownPeriod !== period;
  const wanted = useRef(period);

  const load = useCallback(async () => {
    const key = `${year}-${month}`;
    let next: CheckData;
    try { next = await api(`/api/check?year=${year}&month=${month}`); }
    catch (e) { next = { period: null, lastRun: null, indicators: [], rows: [], counts: {}, error: (e as Error).message }; }
    if (key !== wanted.current) return;   // an older month answered late: ignore it
    setData(next); setShownPeriod(key);
  }, [year, month]);
  useEffect(() => { wanted.current = `${year}-${month}`; load(); }, [load, year, month]);

  // live n8n status; reload the check when a run finishes
  const sync = useSyncStatus(st => {
    load();
    flash(st.lastRun?.unparsed_files ? `Drive index updated · ${st.lastRun.unparsed_files} file names unreadable` : 'Drive index updated');
  });
  const running = !!sync?.running;
  const lastRun = sync ? sync.lastRun : data?.lastRun ?? null;

  async function upload(f: File) {
    if (running) return flash('Upload is paused while the Drive index updates');
    const m = MONTHS.findIndex(n => new RegExp(n, 'i').test(f.name));
    const useMonth = m >= 0 ? m + 1 : month;
    setBusy(true);
    try {
      const r = await api('/api/report', 'POST', { year, month: useMonth, fileName: f.name, csv: await f.text(), by: who() });
      flash(`${r.rows} rows with an accomplishment saved for ${MONTHS[useMonth - 1]}` + (r.fileSaved === false ? ' (the file copy could not be stored)' : ''));
      // switch months only after the report is saved, so the new month loads with it
      if (useMonth === month) await load(); else setMonth(useMonth);
    } catch (e) { flash((e as Error).message); }
    setBusy(false);
  }

  // rows and counts of the office tab that is open (and the "to check" total of every tab)
  const officeRows = useMemo(() => (data?.rows || []).filter(r => r.office_code === office), [data, office]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of officeRows) c[r.status] = (c[r.status] || 0) + 1;
    return c;
  }, [officeRows]);
  const tabToCheck = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of data?.rows || []) if (PROBLEMS.includes(r.status)) c[r.office_code] = (c[r.office_code] || 0) + 1;
    return c;
  }, [data]);
  const list = useMemo(() => officeRows.filter(r => filter === 'problem' ? PROBLEMS.includes(r.status) : r.status === filter), [officeRows, filter]);
  const toCheck = PROBLEMS.reduce((a, k) => a + (counts[k] || 0), 0);
  const tabLabel = OFFICE_TABS.find(t => t.code === office)?.label || office;

  // Drive folder of each indicator code, so the code badge can link to it
  const folderOf = useMemo(() => new Map((data?.indicators || []).map(i => [i.code, i.folder_id ?? null])), [data]);

  function downloadCsv(onlyThisOffice: boolean) {
    const qt = (s: unknown) => '"' + String(s ?? '').replace(/"/g, '""') + '"';
    const L = ['Indicator,Code,Office,Accomplishment,Status,Remarks,Link,Files found'];
    (data?.rows || []).filter(r => (!onlyThisOffice || r.office_code === office) && r.status !== 'Complete' && r.status !== 'Ignored').forEach(r => L.push([
      r.text, r.code || '', OFFICE_NAMES[r.office_code], r.accom, r.status, r.link?.remarks || '', r.link?.drive_link || '',
      r.files.map(f => f.file_name + (f.folder_path ? ' [' + f.folder_path + ']' : '')).join(' | ')].map(qt).join(',')));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + L.join('\n')], { type: 'text/csv' }));
    a.download = `MOV_check_${onlyThisOffice ? tabLabel.replace(/\s+/g, '_') + '_' : ''}${MONTHS[month - 1]}_${year}.csv`; a.click();
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h1 className="text-[22px] font-semibold tracking-tight">MOV check</h1>
        {busy && <p role="status" className="inline-flex items-center gap-1.5 text-xs text-mute"><LoaderCircle className="size-3.5 animate-spin" />Uploading…</p>}
        <div className="ml-auto flex items-center gap-2">
          <select className="field !h-8 !text-[13px]" aria-label="Month" value={month} disabled={busy} onChange={e => setMonth(+e.target.value)}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
          <select className="field !h-8 !text-[13px]" aria-label="Year" value={year} disabled={busy} onChange={e => setYear(+e.target.value)}>{[2026, 2027].map(y => <option key={y}>{y}</option>)}</select>
        </div>
      </div>

      <div className="card flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          {admin && <label title={running ? 'Paused while the Drive index updates' : undefined}
            className={`btn btn-sm btn-primary shrink-0 cursor-pointer whitespace-nowrap has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${busy || loading || running ? 'pointer-events-none opacity-40' : ''}`}>
            <Upload className="size-3.5" />Upload report (CSV)
            <input className="sr-only" type="file" accept=".csv" disabled={busy || loading || running} onChange={e => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
          </label>}
          {loading ? <span aria-hidden className="h-3 w-56 max-w-full animate-pulse rounded-md bg-ink/10 motion-reduce:animate-none" />
            : <p className="min-w-0 truncate text-xs text-mute" title={data?.period?.file_name || undefined}>
              {running ? 'Upload is paused until the Drive index finishes'
                : data?.period ? `${data.period.row_count} rows · ${data.period.file_name || 'upload'} · ${fmt(data.period.imported_at)}${data.period.uploaded_by ? ' · ' + data.period.uploaded_by : ''}` : 'No report uploaded for this month'}
            </p>}
          {admin && !loading && data?.period && <a className="text-xs" href={`/api/report?year=${year}&month=${month}`}>Download</a>}
        </div>
        {running
          ? <p role="status" className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent">
              <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60 motion-reduce:animate-none" /><span className="relative inline-flex size-2 rounded-full bg-accent" /></span>
              n8n is running · updating Drive index{sync?.running?.started_at ? ` · since ${new Date(sync.running.started_at).toLocaleTimeString('en-PH', { timeStyle: 'short' })}` : ''}
            </p>
          : lastRun
            ? <div className="flex flex-wrap items-center gap-2">
                <p className="inline-flex items-center gap-1.5 text-xs text-mute"><i className="size-2 rounded-full bg-ok" aria-hidden />Drive index · {lastRun.cag_files.toLocaleString()} files · {fmt(lastRun.finished_at)}</p>
                {lastRun.unparsed_files > 0 && <Unreadable count={lastRun.unparsed_files} />}
              </div>
            : !loading && <p className="inline-flex items-center gap-1.5 text-xs text-bad"><i className="size-2 rounded-full bg-bad" aria-hidden />Drive index not run yet</p>}
      </div>

      {loading ? <CheckSkeleton /> : <>
      {data?.error && <p role="alert" className="mt-3 rounded-xl bg-bad-bg px-4 py-2.5 text-[13px] text-bad">{data.error}</p>}

      {!!data?.rows.length && <>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="seg max-w-full overflow-x-auto" role="group" aria-label="Office">
            {tabs.map(t => <button key={t.code} className="seg-item !h-7 !px-3 !text-xs" aria-pressed={office === t.code} onClick={() => setOffice(t.code)}>
              {t.label}{tabToCheck[t.code] ? <span className="rounded-full bg-bad px-1.5 text-[10px] font-semibold leading-4 text-white">{tabToCheck[t.code]}</span> : null}</button>)}
          </div>
          <div className="flex gap-2">
            <button className="btn btn-sm" onClick={() => downloadCsv(true)} title={`Download ${tabLabel} (CSV)`}><Download className="size-3.5" />This tab</button>
            {admin && <button className="btn btn-sm" onClick={() => downloadCsv(false)} title="Download all offices (CSV)"><Download className="size-3.5" />All offices</button>}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
          <button className="chip !h-7 !px-3 !text-xs" aria-pressed={filter === 'problem'} onClick={() => setFilter('problem')}>To check ({toCheck})</button>
          {CHIPS.map(k => <button key={k} className={'chip !h-7 !px-3 !text-xs' + (!counts[k] && filter !== k ? ' opacity-50' : '')} aria-pressed={filter === k} onClick={() => setFilter(k)}>{k} ({counts[k] || 0})</button>)}
        </div>
        <datalist id="inds">{data.indicators.map(i => <option key={i.code} value={i.code}>{i.name}</option>)}</datalist>
        {list.length ? <div className="card mt-3 overflow-x-auto"><table className="w-full min-w-[820px] border-collapse text-[13px] [&_.th]:py-1.5 [&_.td]:py-2 [&_.td]:align-top [&_tbody_tr:last-child_td]:border-b-0">
          <thead><tr><th className="th">Indicator</th><th className="th">Office</th><th className="th">Accom.</th><th className="th">Status</th><th className="th">Remarks and MOV link</th></tr></thead>
          <tbody>{list.map(r => <Row key={r.id + r.office_code} r={r} year={year} month={month} folderId={r.code ? folderOf.get(r.code) ?? null : null} onSaved={(m) => { flash(m); load(); }} />)}</tbody>
        </table></div> : <div className="card mt-3 flex flex-col items-center gap-2 px-6 py-10 text-center text-[13px] text-mute"><CheckCircle2 className="size-6 text-ok" />Nothing in this list for {tabLabel}.</div>}
      </>}
      {data && !data.rows.length && !data.error && data.period && <div className="card mt-4 px-6 py-10 text-center text-[13px] text-mute">No rows to check for this month.</div>}
      </>}
      {toast && <Toast>{toast}</Toast>}
    </>
  );
}

/** File id of a Google Drive / Docs file link, or null when the text is not a real file link. */
function driveId(v: string): string | null {
  let u: URL;
  try { u = new URL(v.trim()); } catch { return null; }
  if (u.protocol !== 'https:' || !/^(drive|docs)\.google\.com$/.test(u.hostname)) return null;
  const id = u.pathname.match(/\/d\/([\w-]{20,})/)?.[1] || u.searchParams.get('id');   // /file/d/ID/view  or  /open?id=ID
  return id && /^[\w-]{20,}$/.test(id) ? id : null;
}

function Row({ r, year, month, folderId, onSaved }: { r: CheckRow; year: number; month: number; folderId: string | null; onSaved: (m: string) => void }) {
  const [code, setCode] = useState('');
  const [link, setLink] = useState(r.link?.drive_link || '');
  const [remarks, setRemarks] = useState(r.link?.remarks || '');
  const [info, setInfo] = useState<{ file: Record<string, string> | null; code: string | null; warnings?: string[]; error?: string } | null>(null);
  const [err, setErr] = useState('');
  const [touched, setTouched] = useState(false);
  const linkBad = !!link.trim() && !driveId(link);   // something is typed but it is not a Drive file link
  const folderUrl = folderId ? `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}` : null;

  async function remember(action: 'code' | 'no_folder' | 'ignore', c?: string) {
    setErr('');
    try { await api('/api/alias', 'POST', { key: r.row_key, action, code: c, example: r.text, by: who() });
      onSaved(action === 'code' ? `Saved: this wording is ${c}` : action === 'no_folder' ? 'Saved: no folder yet' : 'Saved: row ignored'); }
    catch (e) { setErr((e as Error).message); }
  }
  async function checkLink(v: string) {
    setInfo(null); setTouched(true);
    if (!v.trim() || !driveId(v)) return;   // no point asking the server about text that is not a Drive link
    try { setInfo(await api(`/api/link?link=${encodeURIComponent(v.trim())}&month=${month}&office=${r.office_code}`)); }
    catch (e) { setInfo({ file: null, code: null, error: (e as Error).message }); }
  }
  async function saveLink(c?: string | null) {
    setErr('');
    try { await api('/api/link', 'POST', { year, month, key: r.row_key, office: r.office_code, link, remarks, code: c || r.code, text: r.text, by: who() });
      onSaved(link ? 'Link saved' : 'Remarks saved'); }
    catch (e) { setErr((e as Error).message); }
  }
  async function removeLink() {
    await api(`/api/link?year=${year}&month=${month}&key=${encodeURIComponent(r.row_key)}&office=${r.office_code}`, 'DELETE');
    onSaved('Link removed');
  }

  return (
    <tr>
      <td className="td max-w-[420px]">
        <div className="font-medium leading-snug">
          {r.code ? (folderUrl
            ? <a href={folderUrl} target="_blank" rel="noopener noreferrer" title={`Open the ${r.code} folder in Drive`}
                className="mr-1.5 rounded-md bg-subtle px-1.5 py-0.5 text-xs font-semibold text-inherit no-underline hover:bg-accent-soft hover:text-accent">{r.code}</a>
            : <span className="mr-1.5 rounded-md bg-subtle px-1.5 py-0.5 text-xs font-semibold" title={r.code_source === 'sheet' ? 'From the filename typed in the sheet' : 'Remembered'}>{r.code}</span>) : null}
          {r.text || '(no wording)'}
        </div>
        {r.ctx && r.ctx !== r.text && <p className="mt-0.5 text-xs text-mute">{r.ctx}</p>}
        <p className="mt-0.5 text-xs text-mute">Sheet row {r.sheet_row}</p>
        {r.status === 'Code unknown' && <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <input className="field !h-7 w-20 !px-2 !text-xs" list="inds" placeholder="Code" aria-label="Indicator code" value={code} onChange={e => setCode(e.target.value.toUpperCase().split(' ')[0])} />
          <button className="btn btn-sm btn-primary" disabled={!code} onClick={() => remember('code', code)}>Save code</button>
          {!!r.suggestions.length && <SuggestPopover suggestions={r.suggestions} onPick={c => remember('code', c)} />}
          <button className="btn btn-sm" onClick={() => remember('no_folder')}>No folder yet</button>
        </div>}
        {r.status === 'Misplaced' && r.files.map(f => <p key={f.drive_file_id} className="mt-2 text-xs text-mute">
          <a href={f.web_view_link} target="_blank" rel="noopener">{f.file_name}</a><br />
          Saved in: {f.folder_path || 'unknown folder'}<br />
          {f.folder_code ? `That is the ${f.folder_code} folder, ` : 'That is not a code folder, '}it belongs in {r.code}</p>)}
        {r.status === 'Complete' && r.files.map(f => <p key={f.drive_file_id} className="mt-1 text-xs"><a href={f.web_view_link} target="_blank" rel="noopener">{f.file_name}</a></p>)}
        {err && <p className="mt-2 text-xs text-bad">{err}</p>}
      </td>
      <td className="td">{OFFICE_NAMES[r.office_code]}{r.note && <p className="text-xs text-mute">{r.note}</p>}</td>
      <td className="td tabular-nums">{r.accom}</td>
      <td className="td"><span className={badgeClass(r.status)}>{r.status}</span>
        {(r.status === 'No folder yet' || r.status === 'Ignored') && <div className="mt-2"><button className="btn btn-sm" onClick={async () => {
          await api(`/api/alias?key=${encodeURIComponent(r.row_key)}`, 'DELETE'); onSaved('Forgotten — the row is checked again'); }}>Undo</button></div>}
      </td>
      <td className="td min-w-[280px]">
        <input className="field !h-7 w-full !text-xs" aria-label="Remarks" value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="Remarks" />
        <input className="field mt-1 !h-7 w-full !text-xs aria-invalid:!border-bad aria-invalid:!outline-bad/30" value={link} onChange={e => { setLink(e.target.value); setInfo(null); }} aria-invalid={touched && linkBad} onBlur={e => checkLink(e.target.value)} placeholder="Paste Drive link" aria-label="Drive link" />
        <div className="mt-1.5 text-xs text-mute empty:hidden">
          {touched && linkBad && <p className="flex items-start gap-1 text-bad"><AlertTriangle className="mt-px size-3.5 shrink-0" />Not a Google Drive file link. Paste the file’s share link (drive.google.com/file/d/…).</p>}
          {info?.error && <p className="text-bad">{info.error}</p>}
          {info && !info.error && !info.file && <p className="flex items-start gap-1 text-warn"><AlertTriangle className="mt-px size-3.5 shrink-0" />Valid link, but the file is not in the Drive index yet (new file or unreadable name).</p>}
          {info?.file && <p><span className="mb-0.5 flex items-center gap-1 font-medium text-ok"><CheckCircle2 className="size-3.5" />Found in the Drive index</span><b className="font-semibold text-ink">{info.file.file_name}</b><br />
            {info.file.folder_path ? 'Saved in: ' + info.file.folder_path : ''}<br />
            {info.file.folder_code ? <>Code from folder: <b className="text-ink">{info.file.folder_code}</b></> : <><span className="text-bad">Not saved in a code folder.</span> Code from the file name: <b className="text-ink">{info.file.file_code || 'none'}</b></>}
            {!!info.warnings?.length && <><br /><span className="text-bad">Check: {info.warnings.join('; ')}</span></>}
          </p>}
        </div>
        {/* buttons appear only when there is something to save or remove */}
        {(link || remarks || r.link) && <div className="mt-1.5 flex flex-wrap gap-1.5">
          <button className="btn btn-sm btn-primary" disabled={(!link && !remarks) || linkBad} title={linkBad ? 'Fix the Drive link first' : undefined} onClick={() => saveLink(info?.code)}>
            {info?.code && info.code !== r.code ? `Save and remember ${info.code}` : 'Save'}</button>
          {r.link && <button className="btn btn-sm" onClick={removeLink}>Remove saved link</button>}
        </div>}
        {r.link && <p className="mt-1.5 text-xs text-mute">Saved{r.link.saved_by ? ' by ' + r.link.saved_by : ''} · {fmt(r.link.saved_at)}</p>}
      </td>
    </tr>
  );
}

/** Small bulb button; click it to open a compact list of suggested codes next to it. */
function SuggestPopover({ suggestions, onPick }: { suggestions: { code: string; name: string }[]; onPick: (code: string) => void }) {
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setPos(null), []);

  function toggle() {
    if (pos) return close();
    const r = btn.current!.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.left, window.innerWidth - 296));
    setPos(window.innerHeight - r.bottom > 260 ? { top: r.bottom + 6, left } : { bottom: window.innerHeight - r.top + 6, left });
  }

  useEffect(() => {
    if (!pos) return;
    const down = (e: MouseEvent) => { const t = e.target as Node; if (!box.current?.contains(t) && !btn.current?.contains(t)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); btn.current?.focus(); } };
    const scroll = (e: Event) => { if (!box.current?.contains(e.target as Node)) close(); };
    window.addEventListener('mousedown', down); window.addEventListener('keydown', key);
    window.addEventListener('resize', close); window.addEventListener('scroll', scroll, true);
    return () => { window.removeEventListener('mousedown', down); window.removeEventListener('keydown', key);
      window.removeEventListener('resize', close); window.removeEventListener('scroll', scroll, true); };
  }, [pos, close]);

  return <>
    <button ref={btn} type="button" onClick={toggle} aria-expanded={!!pos} aria-haspopup="dialog" title="Suggested codes" aria-label={`Suggested codes (${suggestions.length})`}
      className="relative grid size-7 shrink-0 place-items-center rounded-full bg-warn-bg text-warn transition hover:brightness-95 motion-reduce:transition-none">
      <Lightbulb className="size-3.5" />
      <span className="absolute -right-1 -top-1 grid min-w-3.5 place-items-center rounded-full bg-warn px-0.5 text-[9px] font-bold leading-3.5 text-white dark:text-black">{suggestions.length}</span>
    </button>
    {pos && <div ref={box} role="dialog" aria-label="Suggested codes" style={{ top: pos.top, bottom: pos.bottom, left: pos.left }}
      className="fixed z-50 w-72 overflow-hidden rounded-xl border border-line bg-surface shadow-2xl">
      <p className="border-b border-line px-3 py-2 text-xs font-medium text-mute">Suggested codes</p>
      <ul className="max-h-60 overflow-y-auto p-1">
        {suggestions.map(s => <li key={s.code}>
          <button type="button" onClick={() => { close(); onPick(s.code); }}
            className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] leading-snug hover:bg-accent-soft">
            <span className="mt-px shrink-0 rounded bg-subtle px-1.5 text-[11px] font-semibold leading-5">{s.code}</span>
            <span className="min-w-0 flex-1">{s.name}</span>
          </button>
        </li>)}
      </ul>
    </div>}
  </>;
}
