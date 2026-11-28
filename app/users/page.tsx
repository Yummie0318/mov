'use client';
import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { api, fmt } from '@/lib/client';
import { OFFICE_NAMES, OFFICE_TABS } from '@/lib/text';
import { Toast } from '../ui';
import { useMe } from '../nav';
import { TableSkeleton } from '../skeleton';

type Row = { id: number; email: string; full_name: string; user_type: 'admin' | 'user'; office_code: string | null;
  is_active: boolean; created_at: string; last_login_at: string | null };
type Form = { id?: number; full_name: string; email: string; user_type: 'admin' | 'user'; office_code: string; password: string; is_active: boolean };
const EMPTY: Form = { full_name: '', email: '', user_type: 'user', office_code: 'CALC', password: '', is_active: true };
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();

export default function UsersPage() {
  const me = useMe();
  const [rows, setRows] = useState<Row[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(true);   // only the first load shows the skeleton
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(''), 2500); };

  const load = useCallback(() => api('/api/users').then(d => setRows(d.rows)).catch(e => setErr((e as Error).message)).finally(() => setLoading(false)), []);
  useEffect(() => { if (me.type === 'admin') load(); }, [load, me.type]);

  if (me.type !== 'admin') return <p className="card px-6 py-10 text-center text-[13px] text-mute">Only the PENRO admin can manage users.</p>;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy(true); setErr('');
    try {
      await api('/api/users', form.id ? 'PUT' : 'POST', form);
      flash(form.id ? 'Saved' : 'Account added');
      setForm(null); load();
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }
  async function remove(r: Row) {
    if (!confirm(`Delete the account of ${r.full_name}? To keep their name on past changes, turn the account off instead.`)) return;
    try { await api(`/api/users?id=${r.id}`, 'DELETE'); flash('Deleted'); load(); }
    catch (e) { setErr((e as Error).message); }
  }
  const set = (k: keyof Form, v: string | boolean) => setForm(f => f && { ...f, [k]: v });
  const self = form?.id === me.id;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold tracking-tight">Users</h1>
          <p className="max-w-2xl text-xs text-mute"><b>PENRO admin</b> sees every office and manages the report, Memory and users. A <b>CENRO / office user</b> sees and edits only the rows of their own office in Dashboard, Tabulation and MOV check.</p>
        </div>
        {!form && <button className="btn btn-primary btn-sm" onClick={() => { setErr(''); setForm({ ...EMPTY }); }}><Plus className="size-4" />Add user</button>}
      </div>

      {err && <p role="alert" className="mb-3 rounded-xl bg-bad-bg px-4 py-2.5 text-[13px] text-bad">{err}</p>}

      {form && <form key={form.id ?? 'new'} onSubmit={save} className="card mb-3 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[14px] font-semibold">{form.id ? `Edit ${form.full_name}` : 'New user'}</h2>
          <button type="button" className="grid size-7 cursor-pointer place-items-center rounded-full bg-subtle text-mute hover:text-ink" aria-label="Close" onClick={() => setForm(null)}><X className="size-4" /></button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <L label="Full name"><input className="field !h-8 w-full !text-[13px]" autoFocus value={form.full_name} onChange={e => set('full_name', e.target.value)} required /></L>
          <L label="Email"><input className="field !h-8 w-full !text-[13px]" type="email" autoComplete="off" value={form.email} onChange={e => set('email', e.target.value)} required /></L>
          <L label={form.id ? 'New password (leave blank to keep)' : 'Password'}>
            <input className="field !h-8 w-full !text-[13px]" type="password" autoComplete="new-password" value={form.password} onChange={e => set('password', e.target.value)}
              placeholder="At least 8 characters" required={!form.id} />
          </L>
          <L label="User type">
            <select className="field !h-8 w-full !text-[13px]" value={form.user_type} disabled={self} onChange={e => set('user_type', e.target.value)}>
              <option value="user">CENRO / office user</option>
              <option value="admin">PENRO admin (all offices)</option>
            </select>
          </L>
          <L label="CENRO / office">
            <select className="field !h-8 w-full !text-[13px]" value={form.user_type === 'admin' ? '' : form.office_code} disabled={form.user_type === 'admin'} onChange={e => set('office_code', e.target.value)}>
              {form.user_type === 'admin' && <option value="">All offices</option>}
              {OFFICE_TABS.map(t => <option key={t.code} value={t.code}>{OFFICE_NAMES[t.code]} ({t.code})</option>)}
            </select>
          </L>
          {/* on / off switch */}
          <label className="flex h-8 cursor-pointer items-center gap-2 self-end text-[13px]">
            <input type="checkbox" role="switch" className="peer sr-only" checked={form.is_active} disabled={self} onChange={e => set('is_active', e.target.checked)} />
            <span aria-hidden className="relative h-5 w-9 shrink-0 rounded-full bg-line-strong transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-ok peer-checked:after:translate-x-4 peer-disabled:opacity-50 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent motion-reduce:after:transition-none" />
            Account is on (can sign in)
          </label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="btn btn-sm" onClick={() => setForm(null)}>Cancel</button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Saving…' : form.id ? 'Save changes' : 'Add user'}</button>
        </div>
      </form>}

      {loading ? <TableSkeleton rows={6} cols={5} /> : <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-[13px] [&_.th]:py-1.5 [&_.td]:py-2 [&_tbody_tr:last-child_td]:border-b-0">
          <thead><tr><th className="th">Name</th><th className="th">Type</th><th className="th">CENRO / office</th><th className="th">Last sign-in</th><th className="th" /></tr></thead>
          <tbody>{rows.map(r => <tr key={r.id} className={'transition-colors hover:bg-subtle' + (r.is_active ? '' : ' opacity-50')}>
            <td className="td"><div className="flex items-center gap-2.5">
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent">{initials(r.full_name)}</span>
              <div className="min-w-0 leading-tight">
                <p className="font-medium">{r.full_name}{r.id === me.id && <span className="ml-1.5 text-xs font-normal text-mute">(you)</span>}{!r.is_active && <span className="badge badge-gray ml-2">off</span>}</p>
                <p className="text-xs text-mute">{r.email}</p>
              </div>
            </div></td>
            <td className="td">{r.user_type === 'admin' ? <span className="badge badge-ok">PENRO admin</span> : 'Office user'}</td>
            <td className="td">{r.office_code ? OFFICE_NAMES[r.office_code] || r.office_code : <span className="text-mute">All offices</span>}</td>
            <td className="td text-xs text-mute">{r.last_login_at ? fmt(r.last_login_at) : 'Never'}</td>
            <td className="td whitespace-nowrap text-right">
              <button className="btn btn-sm" onClick={() => { setErr(''); setForm({ id: r.id, full_name: r.full_name, email: r.email, user_type: r.user_type, office_code: r.office_code || 'CALC', password: '', is_active: r.is_active }); }}><Pencil className="size-3.5" />Edit</button>
              {r.id !== me.id && <button className="btn btn-sm ml-1.5 hover:!text-bad" aria-label={`Delete ${r.full_name}`} title="Delete" onClick={() => remove(r)}><Trash2 className="size-3.5" /></button>}
            </td>
          </tr>)}</tbody>
        </table>
        {!rows.length && <p className="px-6 py-10 text-center text-[13px] text-mute">No users to show.</p>}
      </div>}
      {toast && <Toast>{toast}</Toast>}
    </>
  );
}

function L({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1 block text-xs font-medium text-mute">{label}</span>{children}</label>;
}
