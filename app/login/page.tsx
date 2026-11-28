'use client';
import { useEffect, useState } from 'react';
import { CircleAlert, Eye, EyeOff, LoaderCircle, Lock, LogIn, Mail, MessageCircle, ShieldCheck, User, type LucideIcon } from 'lucide-react';

const FACEBOOK_URL = 'https://www.facebook.com/arnold.mendoza.5283166';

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
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);

  useEffect(() => {
    fetch('/api/auth/setup', { cache: 'no-store' }).then(r => r.json())
      .then(j => { if (j.error) setErr(j.error); setSetup(!!j.needed); })
      .catch(() => setSetup(false));
  }, []);

  const checkCaps = (e: React.KeyboardEvent) => setCaps(e.getModifierState('CapsLock'));

  const go = () => {
    const next = new URLSearchParams(window.location.search).get('next');
    window.location.href = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    if (setup && !name.trim()) return setErr('Please enter your full name.');
    if (!email.trim() || !password) return setErr('Please enter your email and password.');
    if (setup && password.length < 8) return setErr('The password needs at least 8 characters.');
    if (setup && password !== password2) return setErr('The two passwords are not the same.');
    setBusy(true);
    try {
      if (setup) await post('/api/auth/setup', { name, email, password });
      else await post('/api/auth/login', { email, password });
      go();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  const eye = (
    <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}
      className="grid size-8 cursor-pointer place-items-center rounded-lg text-mute hover:text-accent">
      {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
    </button>
  );

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      {/* soft background glow */}
      <div aria-hidden className="pointer-events-none absolute -top-40 -left-40 size-[480px] rounded-full bg-[#3da1ff]/20 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -right-40 -bottom-40 size-[480px] rounded-full bg-[#0071e3]/15 blur-3xl" />

      <div className="card relative grid w-full max-w-[420px] overflow-hidden md:max-w-[860px] md:grid-cols-2">
        {/* blue panel, desktop only */}
        <aside className="hidden flex-col justify-between gap-12 bg-linear-to-br from-[#3da1ff] to-[#0058b8] p-10 text-white md:flex">
          <Logo className="bg-white/15 ring-1 ring-white/30" />
          <div>
            <h2 className="text-[30px] font-semibold leading-tight tracking-tight">Means of Verification, in one place.</h2>
            <p className="mt-3 text-[14px] text-white/80">Monitoring for PENRO and CENRO offices.</p>
          </div>
          <p className="text-xs text-white/70">PENRO Cagayan</p>
        </aside>

        <section className="flex flex-col justify-center px-6 py-8 sm:px-10 sm:py-12">
          <div className="mb-7 text-center md:text-left">
            <Logo className="mx-auto mb-4 bg-linear-to-b from-[#3da1ff] to-[#0071e3] md:hidden" />
            <h1 className="text-[26px] font-semibold tracking-tight">{setup ? 'Set up MOV Monitor' : 'Welcome back'}</h1>
            <p className="mt-1 text-[14px] text-mute">{setup ? 'Create the first account' : 'Sign in to MOV Monitor'}</p>
          </div>

          <form onSubmit={submit} className="space-y-4" noValidate>
            {setup && <div className="flex gap-3 rounded-xl bg-accent-soft px-3.5 py-3 text-[13px] text-accent">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" />
              <p>No account yet. Create the first <b>PENRO admin</b> account. You can add the CENRO accounts on the Users page.</p>
            </div>}

            {setup && <Field label="Full name" id="name" icon={User} autoComplete="name" placeholder="Your full name"
              value={name} onChange={e => setName(e.target.value)} required />}

            <Field label="Email" id="email" icon={Mail} type="email" autoComplete="username" placeholder="you@example.com"
              autoFocus value={email} onChange={e => setEmail(e.target.value)} required />

            <Field label="Password" id="password" icon={Lock} hint={setup ? 'At least 8 characters' : undefined}
              type={show ? 'text' : 'password'} autoComplete={setup ? 'new-password' : 'current-password'}
              placeholder="Enter your password" value={password} onChange={e => setPassword(e.target.value)}
              onKeyDown={checkCaps} onKeyUp={checkCaps} trailing={eye} required />

            {setup && <Field label="Type the password again" id="password2" icon={Lock} type={show ? 'text' : 'password'}
              autoComplete="new-password" placeholder="Repeat your password" value={password2}
              onChange={e => setPassword2(e.target.value)} onKeyDown={checkCaps} onKeyUp={checkCaps} required />}

            {caps && <p role="status" className="text-xs font-medium text-bad">Caps Lock is on.</p>}

            {err && <p role="alert" className="flex gap-2 rounded-xl bg-bad-bg px-3.5 py-2.5 text-[13px] text-bad">
              <CircleAlert className="mt-0.5 size-4 shrink-0" />{err}
            </p>}

            <button type="submit" className="btn btn-primary h-11 w-full justify-center" disabled={busy || setup === null}>
              {busy || setup === null ? <LoaderCircle className="size-4 animate-spin" /> : <LogIn className="size-4" />}
              {setup === null ? 'Loading…' : busy ? 'Please wait…' : setup ? 'Create admin and sign in' : 'Sign in'}
            </button>
          </form>

          {setup === false && (
            <p className="mt-6 text-center text-[13px] text-mute">
              Forgot your password?{' '}
              <a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
                <MessageCircle className="size-3.5" />Message me on Facebook
              </a>
            </p>
          )}
        </section>
      </div>
    </main>
  );
}

function Logo({ className = '' }: { className?: string }) {
  return <div className={`grid size-14 place-items-center rounded-[14px] text-[15px] font-bold tracking-tight text-white shadow-sm ${className}`}>MOV</div>;
}

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string; icon: LucideIcon; hint?: string; trailing?: React.ReactNode;
};

function Field({ label, id, hint, icon: Icon, trailing, ...input }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between text-[13px] font-medium">
        {label}{hint && <span className="text-xs font-normal text-mute">{hint}</span>}
      </label>
      <div className="relative">
        <Icon aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-mute" />
        <input id={id} {...input} className={`field w-full pl-10! ${trailing ? 'pr-11!' : ''}`} />
        {trailing && <div className="absolute top-1/2 right-1.5 -translate-y-1/2">{trailing}</div>}
      </div>
    </div>
  );
}