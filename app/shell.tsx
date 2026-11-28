'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Brain, ClipboardCheck, KeyRound, LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Table2, UserRound, Users, X } from 'lucide-react';
import { MeContext } from './nav';
import type { Me } from '@/lib/auth';

const KEY = 'sidebar:collapsed';
const ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/tabulation', label: 'Tabulation', icon: Table2 },
  { href: '/', label: 'MOV check', icon: ClipboardCheck },
  { href: '/memory', label: 'Memory', icon: Brain, admin: true },
  { href: '/users', label: 'Users', icon: Users, admin: true },
  { href: '/account', label: 'My account', icon: KeyRound, hidden: true },
];

/** Hide on the desktop rail only (on mobile the drawer always shows labels). */
const RAIL_HIDE = 'group-data-[state=collapsed]/sidebar:lg:hidden';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  // the login page has no sidebar
  if (path === '/login') return <>{children}</>;
  return <SignedIn>{children}</SignedIn>;
}

/** Loads the signed-in person once, then shows the app. */
function SignedIn({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' }).then(async r => {
      if (r.status === 401) { window.location.href = '/login?next=' + encodeURIComponent(window.location.pathname); return; }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
      setMe(j.me);
    }).catch(e => setErr((e as Error).message));
  }, []);
  if (err) return <p className="m-8 rounded-xl bg-bad-bg px-4 py-2.5 text-[13px] text-bad">{err}</p>;
  if (!me) return <div className="grid h-dvh place-items-center text-[13px] text-mute" aria-live="polite">Loading…</div>;
  return <MeContext.Provider value={me}><Frame me={me}>{children}</Frame></MeContext.Provider>;
}

function Frame({ me, children }: { me: Me; children: React.ReactNode }) {
  const path = usePathname();
  const items = ITEMS.filter(i => !i.admin || me.type === 'admin');
  const signOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    window.location.href = '/login';
  };
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false); // mobile drawer, separate from desktop collapse
  const asideRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  // start expanded (matches the server render), then restore the saved choice
  useEffect(() => { try { setCollapsed(localStorage.getItem(KEY) === '1'); } catch { /* ignore */ } }, []);

  const toggle = useCallback(() => {
    setCollapsed(c => { try { localStorage.setItem(KEY, c ? '0' : '1'); } catch { /* ignore */ } return !c; });
  }, []);

  // Ctrl/Cmd + B toggles, Esc closes the drawer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable=true]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); toggle(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);

  // close the drawer after navigating
  useEffect(() => { setOpen(false); }, [path]);

  // drawer: lock scroll, move focus in, keep Tab inside, give focus back when closed
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const aside = asideRef.current;
    const focusables = () => Array.from(aside?.querySelectorAll<HTMLElement>('a[href], button, input') || []).filter(el => el.offsetParent !== null);
    focusables()[0]?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const f = focusables(); if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', trap);
    const opener = openerRef.current;
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', trap); opener?.focus(); };
  }, [open]);

  const fill = path.startsWith('/tabulation');
  const current = items.find(i => (i.href === '/' ? path === '/' : path.startsWith(i.href)));

  return (
    <div className="flex h-dvh overflow-hidden">
      {open && <div className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)} aria-hidden />}

      <aside
        id="sidebar"
        ref={asideRef}
        data-state={collapsed ? 'collapsed' : 'expanded'}
        className={[
          'group/sidebar flex shrink-0 flex-col border-r border-line bg-sidebar backdrop-blur-2xl backdrop-saturate-150',
          'transition-[width,translate,visibility] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
          'fixed inset-y-0 left-0 z-40 w-72 shadow-2xl lg:static lg:z-auto lg:shadow-none',
          open ? 'visible translate-x-0' : 'invisible -translate-x-full lg:visible lg:translate-x-0',
          'lg:w-64 lg:data-[state=collapsed]:w-[72px]',
        ].join(' ')}
      >
        <div className="flex h-16 items-center gap-3 px-4">
          <div className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-linear-to-b from-[#3da1ff] to-[#0071e3] text-[13px] font-bold tracking-tight text-white shadow-sm">MOV</div>
          <div className={`min-w-0 leading-tight ${RAIL_HIDE}`}>
            <div className="truncate text-[15px] font-semibold tracking-tight">MOV Monitor</div>
            <div className="truncate text-xs text-mute">{me.type === 'admin' ? 'PENRO Cagayan · all offices' : me.officeName}</div>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close sidebar"
            className="ml-auto grid size-10 place-items-center rounded-xl text-mute hover:bg-subtle lg:hidden">
            <X className="size-5" />
          </button>
        </div>

        <nav aria-label="Primary" className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {items.filter(i => !i.hidden).map(({ href, label, icon: Icon }) => {
            const active = current?.href === href;
            return (
              <Link key={href} href={href} title={label} aria-label={label} aria-current={active ? 'page' : undefined}
                className={[
                  'relative flex h-10 items-center gap-3 rounded-xl px-[11px] text-[14px] no-underline transition-colors hover:no-underline motion-reduce:transition-none',
                  active ? 'bg-accent-soft font-semibold text-accent' : 'font-medium text-ink/80 hover:bg-ink/5 hover:text-ink',
                ].join(' ')}>
                {active && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-accent" aria-hidden />}
                <Icon className="size-5 shrink-0" strokeWidth={active ? 2.2 : 1.8} />
                <span className={`truncate ${RAIL_HIDE}`}>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-line p-3">
          <Link href="/account" title={`${me.name} · ${me.email}`} aria-label="My account"
            className="flex h-12 items-center gap-3 rounded-xl bg-ink/5 px-[11px] text-ink no-underline hover:bg-ink/10 hover:no-underline group-data-[state=collapsed]/sidebar:lg:justify-center group-data-[state=collapsed]/sidebar:lg:px-0">
            <UserRound className="size-5 shrink-0 text-mute" />
            <span className={`min-w-0 flex-1 leading-tight ${RAIL_HIDE}`}>
              <span className="block truncate text-[14px] font-medium">{me.name}</span>
              <span className="block truncate text-xs text-mute">{me.type === 'admin' ? 'PENRO admin' : me.officeName}</span>
            </span>
          </Link>
          <button type="button" onClick={signOut} title="Sign out" aria-label="Sign out"
            className="flex h-10 w-full items-center gap-3 rounded-xl px-[11px] text-[14px] font-medium text-mute transition-colors hover:bg-ink/5 hover:text-ink">
            <LogOut className="size-5 shrink-0" />
            <span className={`truncate ${RAIL_HIDE}`}>Sign out</span>
          </button>
          <button type="button" onClick={toggle} aria-expanded={!collapsed} aria-controls="sidebar"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'}
            className="hidden h-10 w-full items-center gap-3 rounded-xl px-[11px] text-[14px] font-medium text-mute transition-colors hover:bg-ink/5 hover:text-ink lg:flex">
            {collapsed ? <PanelLeftOpen className="size-5 shrink-0" /> : <PanelLeftClose className="size-5 shrink-0" />}
            <span className={`truncate ${RAIL_HIDE}`}>Collapse</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-sidebar px-3 backdrop-blur-2xl lg:hidden">
          <button ref={openerRef} type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="sidebar" aria-label="Open sidebar"
            className="grid size-10 place-items-center rounded-xl hover:bg-subtle">
            <Menu className="size-5" />
          </button>
          <span className="text-[15px] font-semibold tracking-tight">{current?.label ?? 'MOV Monitor'}</span>
        </header>
        {/* Tabulation fills the screen so only its table scrolls; other pages scroll normally */}
        <main className={`min-w-0 flex-1 ${fill ? 'overflow-hidden' : 'overflow-y-auto'}`}>
          <div className={`mx-auto w-full px-4 sm:px-8 ${fill ? 'flex h-full max-w-none flex-col pb-4 pt-5' : 'max-w-[1320px] pb-16 pt-6 lg:pt-10'}`}>{children}</div>
        </main>
      </div>
    </div>
  );
}