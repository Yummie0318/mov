'use client';
import { useState } from 'react';
import { api } from '@/lib/client';
import { PageHeader, Toast } from '../ui';
import { useMe } from '../nav';

export default function AccountPage() {
  const me = useMe();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [next2, setNext2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (next !== next2) return setErr('The two new passwords are not the same.');
    setBusy(true);
    try {
      await api('/api/auth/password', 'POST', { current, next });
      setCurrent(''); setNext(''); setNext2('');
      setToast('Password changed'); setTimeout(() => setToast(''), 2500);
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="My account" />
      <div className="grid max-w-3xl gap-6 md:grid-cols-2">
        <div className="card px-5 py-5 text-[13px]">
          <h2 className="mb-3 text-[15px] font-semibold">Signed in as</h2>
          <dl className="space-y-2">
            <div><dt className="text-xs text-mute">Name</dt><dd className="font-medium">{me.name}</dd></div>
            <div><dt className="text-xs text-mute">Email</dt><dd>{me.email}</dd></div>
            <div><dt className="text-xs text-mute">User type</dt><dd>{me.type === 'admin' ? 'PENRO admin' : 'CENRO / office user'}</dd></div>
            <div><dt className="text-xs text-mute">Office</dt><dd>{me.officeName || 'All offices'}</dd></div>
          </dl>
          <p className="mt-4 text-xs text-mute">To change your name, email or office, ask the PENRO admin.</p>
        </div>
        <form onSubmit={save} className="card space-y-4 px-5 py-5">
          <h2 className="text-[15px] font-semibold">Change password</h2>
          <label className="block"><span className="mb-1.5 block text-[13px] font-medium">Current password</span>
            <input className="field w-full" type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} required /></label>
          <label className="block"><span className="mb-1.5 block text-[13px] font-medium">New password</span>
            <input className="field w-full" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={next} onChange={e => setNext(e.target.value)} required /></label>
          <label className="block"><span className="mb-1.5 block text-[13px] font-medium">New password again</span>
            <input className="field w-full" type="password" autoComplete="new-password" value={next2} onChange={e => setNext2(e.target.value)} required /></label>
          {err && <p role="alert" className="rounded-xl bg-bad-bg px-3.5 py-2.5 text-[13px] text-bad">{err}</p>}
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
          <p className="text-xs text-mute">Your other browsers are signed out when you change it.</p>
        </form>
      </div>
      {toast && <Toast>{toast}</Toast>}
    </>
  );
}
