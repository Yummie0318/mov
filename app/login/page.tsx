'use client';
import { useEffect, useState } from 'react';
import { LogIn, ShieldCheck } from 'lucide-react';

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
}

export default function LoginPage() {
  const [setup, setSetup] = useState<boolean | null>(null);   // true = no account yet: create the first admin
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/auth/setup', { cache: 'no-store' }).then(r => r.json())
      .then(j => { if (j.error) setErr(j.error); setSetup(!!j.needed); })
      .catch(() => setSetup(false));
  }, []);

  const go = () => {
    const next = new URLSearchParams(window.location.search).get('next');
    window.location.href = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    if (setup && password !== password2) return setErr('The two passwords are not the same.');
    setBusy(true);
    try {
      if (setup) await post('/api/auth/setup', { name, email, password });
      else await post('/api/auth/login', { email, password });
      go();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-[380px]">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-4 grid size-14 place-items-center rounded-[14px] bg-linear-to-b from-[#3da1ff] to-[#0071e3] text-[15px] font-bold tracking-tight text-white shadow-sm">MOV</div>
          <h1 className="text-[26px] font-semibold tracking-tight">MOV Monitor</h1>
          <p className="mt-1 text-[14px] text-mute">PENRO Cagayan</p>
        </div>

        <form onSubmit={submit} className="card space-y-4 px-6 py-6" noValidate>
          {setup && <div className="flex gap-3 rounded-xl bg-accent-soft px-3.5 py-3 text-[13px] text-accent">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" />
            <p>No account yet. Create the first <b>PENRO admin</b> account. You can add the CENRO accounts on the Users page.</p>
          </div>}

          {setup && <Field label="Full name" id="name">
            <input id="name" className="field w-full" autoComplete="name" value={name} onChange={e => setName(e.target.value)} required />
          </Field>}
          <Field label="Email" id="email">
            <input id="email" className="field w-full" type="email" autoComplete="username" autoFocus value={email}
              onChange={e => setEmail(e.target.value)} required />
          </Field>
          <Field label="Password" id="password" hint={setup ? 'At least 8 characters' : undefined}>
            <input id="password" className="field w-full" type="password" autoComplete={setup ? 'new-password' : 'current-password'}
              value={password} onChange={e => setPassword(e.target.value)} required />
          </Field>
          {setup && <Field label="Type the password again" id="password2">
            <input id="password2" className="field w-full" type="password" autoComplete="new-password" value={password2}
              onChange={e => setPassword2(e.target.value)} required />
          </Field>}

          {err && <p role="alert" className="rounded-xl bg-bad-bg px-3.5 py-2.5 text-[13px] text-bad">{err}</p>}

          <button type="submit" className="btn btn-primary w-full justify-center" disabled={busy || setup === null}>
            <LogIn className="size-4" />{busy ? 'Please wait…' : setup ? 'Create admin and sign in' : 'Sign in'}
          </button>
        </form>
        {!setup && <p className="mt-4 text-center text-xs text-mute">Forgot your password? Ask the PENRO admin to set a new one.</p>}
      </div>
    </main>
  );
}

function Field({ label, id, hint, children }: { label: string; id: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between text-[13px] font-medium">
        {label}{hint && <span className="text-xs font-normal text-mute">{hint}</span>}
      </label>
      {children}
    </div>
  );
}
