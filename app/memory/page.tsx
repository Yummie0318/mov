'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, fmt, who } from '@/lib/client';
import { Download, Plus, Search, Upload, X } from 'lucide-react';
import { useMe } from '../nav';
import { TableSkeleton } from '../skeleton';

type Alias = { alias_norm: string; indicator_code: string | null; action: string; source: string;
  example_text: string | null; created_by: string | null; updated_at: string; folder_name: string | null };
type Rule = { id: number; kind: string; value: string; note: string | null };

const RULE_LABEL: Record<string, string> = {
  exclude_row: 'Leave out rows with this wording',
  sub_row: 'Leave out breakdown lines with this wording',
  penro_only_code: 'Only PENR Office uploads, for the province total',
};
const ACTION_LABEL: Record<string, string> = { code: 'Code', no_folder: 'No folder yet', ignore: 'Ignored' };

export default function MemoryPage() {
  const me = useMe();
  if (me.type !== 'admin') return <p className="card px-6 py-10 text-center text-[13px] text-mute">Only the PENRO admin can open Memory.</p>;
  return <MemoryInner />;
}

function MemoryInner() {
  const [aliases, setAliases] = useState<Alias[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [tab, setTab] = useState<'rules' | 'words'>('rules');
  const [rule, setRule] = useState({ kind: 'exclude_row', value: '', note: '' });
  const [loading, setLoading] = useState(true);   // only the first load shows the skeleton

  const load = useCallback(async () => {
    try {
      const [a, r] = await Promise.all([api('/api/alias'), api('/api/rules')]);
      setAliases(a.rows); setRules(r.rows);
    } catch (e) { setMsg((e as Error).message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function importFile(f: File) {
    try {
      const data = JSON.parse(await f.text());
      const r = await api('/api/memory', 'POST', { year: 2026, data, by: who() });
      setMsg(`Imported ${r.codes} codes and ${r.links} links. Entries already in the database were kept.`);
      load();
    } catch (e) { setMsg('Import failed: ' + (e as Error).message); }
  }
  async function forget(key: string) {
    try { await api(`/api/alias?key=${encodeURIComponent(key)}`, 'DELETE'); load(); }
    catch (e) { setMsg((e as Error).message); }
  }
  async function addRule() {
    try { await api('/api/rules', 'POST', rule); setRule({ ...rule, value: '', note: '' }); load(); }
    catch (e) { setMsg((e as Error).message); }
  }
  async function delRule(id: number) {
    try { await api(`/api/rules?id=${id}`, 'DELETE'); load(); }
    catch (e) { setMsg((e as Error).message); }
  }

  const s = search.toLowerCase();
  const shown = aliases.filter(a => !s || [a.alias_norm, a.indicator_code, a.example_text, a.folder_name].some(x => (x || '').toLowerCase().includes(s)));

  const TABLE = 'w-full border-collapse text-[13px] [&_.th]:py-1.5 [&_.td]:py-2 [&_tbody_tr:last-child_td]:border-b-0';
  const count = (n: number) => <span className="text-xs font-normal text-mute">{loading ? '…' : n}</span>;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-semibold tracking-tight">Memory</h1>
        <div className="flex gap-2">
          <a href="/api/memory" className="btn btn-sm no-underline" title="Download a backup of everything remembered (JSON)"><Download className="size-3.5" />Backup</a>
          <label className="btn btn-sm cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent" title="Import mov_learned.json from the old MOV check page">
            <Upload className="size-3.5" />Import
            <input className="sr-only" type="file" accept=".json" onChange={e => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
          </label>
        </div>
      </div>
      {msg && <p role="status" className="mb-3 flex items-start justify-between gap-3 rounded-xl bg-subtle px-4 py-2.5 text-[13px]">{msg}
        <button type="button" onClick={() => setMsg('')} aria-label="Dismiss" className="shrink-0 text-mute hover:text-ink"><X className="size-4" /></button></p>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="seg max-w-full overflow-x-auto" role="group" aria-label="Memory">
          <button className="seg-item" aria-pressed={tab === 'rules'} onClick={() => setTab('rules')}>Rules{count(rules.length)}</button>
          <button className="seg-item" aria-pressed={tab === 'words'} onClick={() => setTab('words')}>Remembered wordings{count(aliases.length)}</button>
        </div>
        {tab === 'words' && <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-mute" />
          <input className="field !h-8 w-full !pl-9 !text-[13px]" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search wording or code" aria-label="Search wording or code" />
        </div>}
      </div>

      {tab === 'rules' && <section className="mt-3">
        <form onSubmit={e => { e.preventDefault(); if (rule.value) addRule(); }} className="card flex flex-wrap items-center gap-2 p-2">
          <select className="field !h-8 min-w-0 !text-[13px]" aria-label="Rule type" value={rule.kind} onChange={e => setRule({ ...rule, kind: e.target.value })}>
            {Object.entries(RULE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <input className="field !h-8 min-w-48 flex-1 !text-[13px]" aria-label="Value" value={rule.value} onChange={e => setRule({ ...rule, value: e.target.value })} placeholder={rule.kind === 'penro_only_code' ? 'Code, e.g. L6' : 'Wording as in the report'} />
          <input className="field !h-8 min-w-40 flex-1 !text-[13px]" aria-label="Why" value={rule.note} onChange={e => setRule({ ...rule, note: e.target.value })} placeholder="Why (optional)" />
          <button type="submit" className="btn btn-sm btn-primary" disabled={!rule.value}><Plus className="size-3.5" />Add rule</button>
        </form>
        {loading ? <TableSkeleton rows={6} cols={4} className="mt-3" /> : <div className="card mt-3 overflow-x-auto"><table className={TABLE + ' min-w-[640px]'}>
          <thead><tr><th className="th">Rule</th><th className="th">Value</th><th className="th">Note</th><th className="th"></th></tr></thead>
          <tbody>{rules.map(r => <tr key={r.id} className="transition-colors hover:bg-subtle"><td className="td">{RULE_LABEL[r.kind]}</td><td className="td font-semibold">{r.value}</td><td className="td text-mute">{r.note}</td>
            <td className="td text-right"><button className="btn btn-sm" onClick={() => delRule(r.id)}>Remove</button></td></tr>)}</tbody>
        </table>{!rules.length && <p className="px-6 py-10 text-center text-[13px] text-mute">No rules yet. Add one above.</p>}</div>}
      </section>}

      {tab === 'words' && <section className="mt-3">
        {loading ? <TableSkeleton rows={8} cols={5} /> : <div className="card overflow-x-auto"><table className={TABLE + ' min-w-[720px]'}>
          <thead><tr><th className="th">Wording in the report</th><th className="th">Remembered as</th><th className="th">Source</th><th className="th">Saved</th><th className="th"></th></tr></thead>
          <tbody>{shown.slice(0, 300).map(a => <tr key={a.alias_norm} className="transition-colors hover:bg-subtle">
            <td className="td">{a.example_text || <span className="text-xs text-mute">{a.alias_norm}</span>}</td>
            <td className="td">{a.action === 'code' ? <><b className="rounded-md bg-subtle px-1.5 py-0.5 text-xs font-semibold">{a.indicator_code}</b>{a.folder_name && <p className="mt-0.5 text-xs text-mute">{a.folder_name}</p>}</> : <span className="badge badge-gray">{ACTION_LABEL[a.action]}</span>}</td>
            <td className="td text-xs text-mute">{a.source}</td>
            <td className="td text-xs text-mute">{fmt(a.updated_at)}{a.created_by ? ' · ' + a.created_by : ''}</td>
            <td className="td text-right"><button className="btn btn-sm" onClick={() => forget(a.alias_norm)}>Forget</button></td></tr>)}</tbody>
        </table>{!shown.length && <p className="px-6 py-10 text-center text-[13px] text-mute">{search ? 'Nothing remembered matches your search.' : 'Nothing remembered yet.'}</p>}</div>}
        {shown.length > 300 && <p className="mt-2 text-xs text-mute">Showing 300 of {shown.length}. Search to narrow down.</p>}
      </section>}
    </>
  );
}