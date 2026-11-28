'use client';
import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { api, fmt } from '@/lib/client';
import { OFFICE_NAMES, OFFICE_TABS } from '@/lib/text';
import { PageHeader, Toast } from '../ui';
import { useMe } from '../nav';

type Row = { id: number; email: string; full_name: string; user_type: 'admin' | 'user'; office_code: string | null;
  is_active: boolean; created_at: string; last_login_at: string | null };
type Form = { id?: number; full_name: string; email: string; user_type: 'admin' | 'user'; office_code: string; password: string; is_active: boolean };
const EMPTY: Form = { full_name: '', email: '', user_type: 'user', office_code: 'CALC', password: '', is_active: true };

export default function UsersPage() {
  const me = useMe();
  const [rows, setRows] = useState<Row[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(''), 2500); };

  const load = useCallback(() => api('/api/users').then(d => setRows(d.rows)).catch(e => setErr((e as Error).message)), []);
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
      <PageHeader title="Users" actions={!form && <button className="btn btn-primary btn-sm" onClick={() => { setErr(''); setForm({ ...EMPTY }); }}><Plus className="size-4" />Add user</button>}>
        <b>PENRO admin</b> sees every office and manages the report, Memory and users. A <b>CENRO / office user</b> sees and edits only the rows of their own office in Dashboard, Tabulation and MOV check.
      </PageHeader>

      {err && <p role="alert" className="mb-4 rounded-xl bg-bad-bg px-4 py-2.5 text-[13px] text-bad">{err}</p>}

      {form && <form onSubmit={save} className="card mb-6 px-5 py-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">{form.id ? `Edit ${form.full_name}` : 'New user'}</h2>
          <button type="button" className="grid size-8 place-items-center rounded-lg text-mute hover:bg-subtle" aria-label="Close" onClick={() => setForm(null)}><X className="size-4" /></button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <L label="Full name"><input className="field w-full" value={form.full_name} onChange={e => set('full_name', e.target.value)} required /></L>
          <L label="Email"><input className="field w-full" type="email" autoComplete="off" value={form.email} onChange={e => set('email', e.target.value)} required /></L>
          <L label="User type">
            <select className="field w-full" value={form.user_type} disabled={self} onChange={e => set('user_type', e.target.value)}>
              <option value="user">CENRO / office user</option>
              <option value="admin">PENRO admin (all offices)</option>
            </select>
          </L>
          <L label="CENRO / office">
            <select className="field w-full" value={form.user_type === 'admin' ? '' : form.office_code} disabled={form.user_type === 'admin'} onChange={e => set('office_code', e.target.value)}>
              {form.user_type === 'admin' && <option value="">All offices</option>}
              {OFFICE_TABS.map(t => <option key={t.code} value={t.code}>{OFFICE_NAMES[t.code]} ({t.code})</option>)}
            </select>
          </L>
          <L label={form.id ? 'New password (leave blank to keep)' : 'Password'}>
            <input className="field w-full" type="password" autoComplete="new-password" value={form.password} onChange={e => set('password', e.target.value)}
              placeholder="At least 8 characters" required={!form.id} />
          </L>
          <label className="flex items-center gap-2 self-end pb-2 text-[13px]">
            <input type="checkbox" checked={form.is_active} disabled={self} onChange={e => set('is_active', e.target.checked)} />
            Account is on (can sign in)
          </label>
        </div>
        <div className="mt-5 flex gap-2">
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Saving…' : form.id ? 'Save changes' : 'Add user'}</button>
          <button type="button" className="btn btn-sm" onClick={() => setForm(null)}>Cancel</button>
        </div>
      </form>}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-[13px] [&_tbody_tr:last-child_td]:border-b-0">
          <thead><tr><th className="th">Name</th><th className="th">Email</th><th className="th">Type</th><th className="th">CENRO / office</th><th className="th">Last sign-in</th><th className="th" /></tr></thead>
          <tbody>{rows.map(r => <tr key={r.id} className={r.is_active ? '' : 'opacity-50'}>
            <td className="td font-medium">{r.full_name}{r.id === me.id && <span className="ml-1.5 text-xs font-normal text-mute">(you)</span>}{!r.is_active && <span className="badge badge-gray ml-2">off</span>}</td>
            <td className="td">{r.email}</td>
            <td className="td">{r.user_type === 'admin' ? <span className="badge badge-ok">PENRO admin</span> : 'Office user'}</td>
            <td className="td">{r.office_code ? OFFICE_NAMES[r.office_code] || r.office_code : <span className="text-mute">All offices</span>}</td>
            <td className="td text-xs text-mute">{r.last_login_at ? fmt(r.last_login_at) : 'Never'}</td>
            <td className="td whitespace-nowrap text-right">
              <button className="btn btn-sm" onClick={() => { setErr(''); setForm({ id: r.id, full_name: r.full_name, email: r.email, user_type: r.user_type, office_code: r.office_code || 'CALC', password: '', is_active: r.is_active }); }}><Pencil className="size-3.5" />Edit</button>
              {r.id !== me.id && <button className="btn btn-sm ml-1.5" aria-label={`Delete ${r.full_name}`} onClick={() => remove(r)}><Trash2 className="size-3.5" /></button>}
            </td>
          </tr>)}</tbody>
        </table>
      </div>
      {toast && <Toast>{toast}</Toast>}
    </>
  );
}

function L({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1.5 block text-[13px] font-medium">{label}</span>{children}</label>;
}
