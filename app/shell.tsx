'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Brain, ClipboardCheck, KeyRound, LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Table2, UserRound, Users, X } from 'lucide-react';
import { MeContext } from './nav';
import { PageSkeleton, Sk } from './skeleton';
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

const readCollapsed = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const LOGO = 'grid size-9 shrink-0 place-items-center rounded-[10px] bg-linear-to-b from-[#3da1ff] to-[#0071e3] text-[12px] font-bold tracking-tight text-white shadow-sm';
const SIDE_BTN = 'h-10 w-full items-center gap-3 rounded-lg px-[11px] text-[13px] font-medium text-mute transition-colors hover:bg-ink/5 hover:text-ink lg:h-9';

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
  if (!me) return <ShellSkeleton />;
  return <MeContext.Provider value={me}><Frame me={me}>{children}</Frame></MeContext.Provider>;
}

/** Same layout as the app, in grey, so nothing jumps when the real page appears. */
function ShellSkeleton() {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => { setCollapsed(readCollapsed()); }, []);
  const fill = path.startsWith('/tabulation');
  return (
    <div className="flex h-dvh overflow-hidden">
      <aside aria-hidden className={`hidden shrink-0 flex-col border-r border-line bg-sidebar lg:flex ${collapsed ? 'w-16' : 'w-60'}`}>
        <div className="flex h-14 items-center gap-3 px-3.5">
          <div className={LOGO}>MOV</div>
          {!collapsed && <div className="flex-1 space-y-1.5"><Sk className="h-3 w-24" /><Sk className="h-2.5 w-32" /></div>}
        </div>
        <div className="flex-1 space-y-1 px-3 py-2">
          {[0, 1, 2, 3, 4].map(n => <div key={n} className="flex h-9 items-center gap-3 px-[11px]">
            <Sk className="size-[18px] shrink-0" />{!collapsed && <Sk className="h-3 w-24" />}
          </div>)}
        </div>
        <div className="border-t border-line p-3"><div className="flex h-11 items-center gap-3 px-1">
          <Sk className="size-8 shrink-0 !rounded-full" />{!collapsed && <Sk className="h-3 w-28" />}
        </div></div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-sidebar px-3 lg:hidden">
          <Sk className="size-8" /><Sk className="h-3.5 w-28" />
        </header>
        <main className="min-w-0 flex-1 overflow-hidden">
          <div className={`mx-auto w-full px-3 sm:px-6 ${fill ? 'max-w-none pb-3 pt-4 lg:flex lg:h-full lg:flex-col' : 'max-w-[1280px] pb-12 pt-4 lg:pt-6'}`}><PageSkeleton path={path} /></div>
        </main>
      </div>
    </div>
  );
}

function Frame({ me, children }: { me: Me; children: React.ReactNode }) {
  const path = usePathname();
  const items = ITEMS.filter(i => !i.admin || me.type === 'admin');
  const signOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    window.location.href = '/login';
  };
  // Frame only renders in the browser (after /api/auth/me answers), so the saved choice can be read right away
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [open, setOpen] = useState(false); // mobile drawer, separate from desktop collapse
  const asideRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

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
    <div className="flex h-dvh overflow-hidden print:h-auto print:overflow-visible">
      {open && <div className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)} aria-hidden />}

      <aside
        id="sidebar"
        ref={asideRef}
        data-state={collapsed ? 'collapsed' : 'expanded'}
        className={[
          'group/sidebar flex shrink-0 flex-col border-r border-line bg-sidebar backdrop-blur-2xl backdrop-saturate-150 print:hidden',
          'transition-[width,translate,visibility] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
          'fixed inset-y-0 left-0 z-40 w-72 shadow-2xl lg:static lg:z-auto lg:shadow-none',
          open ? 'visible translate-x-0' : 'invisible -translate-x-full lg:visible lg:translate-x-0',
          'lg:w-60 lg:data-[state=collapsed]:w-16',
        ].join(' ')}
      >
        <div className="flex h-14 items-center gap-3 px-3.5">
          <div className={LOGO}>MOV</div>
          <div className={`min-w-0 leading-tight ${RAIL_HIDE}`}>
            <div className="truncate text-[14px] font-semibold tracking-tight">MOV Monitor</div>
            <div className="truncate text-[11px] text-mute">{me.type === 'admin' ? 'PENRO Cagayan · all offices' : me.officeName}</div>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close sidebar"
            className="ml-auto grid size-10 place-items-center rounded-xl text-mute hover:bg-subtle lg:hidden">
            <X className="size-5" />
          </button>
        </div>

        <nav aria-label="Primary" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
          {items.filter(i => !i.hidden).map(({ href, label, icon: Icon }) => {
            const active = current?.href === href;
            return (
              <Link key={href} href={href} title={label} aria-label={label} aria-current={active ? 'page' : undefined}
                className={[
                  'flex h-10 items-center gap-3 rounded-lg px-[11px] text-[13px] no-underline transition-colors hover:no-underline motion-reduce:transition-none lg:h-9',
                  active ? 'bg-accent font-semibold text-white shadow-sm' : 'font-medium text-ink/80 hover:bg-ink/5 hover:text-ink',
                ].join(' ')}>
                <Icon className="size-[18px] shrink-0" strokeWidth={active ? 2.2 : 1.8} />
                <span className={`truncate ${RAIL_HIDE}`}>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-0.5 border-t border-line p-3">
          <Link href="/account" title={`${me.name} · ${me.email}`} aria-label="My account" aria-current={current?.href === '/account' ? 'page' : undefined}
            className="mb-1 flex h-11 items-center gap-2.5 rounded-lg px-1 text-ink no-underline hover:bg-ink/5 hover:no-underline aria-[current=page]:bg-accent-soft">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent">
              {initials(me.name) || <UserRound className="size-4" />}
            </span>
            <span className={`min-w-0 flex-1 leading-tight ${RAIL_HIDE}`}>
              <span className="block truncate text-[13px] font-medium">{me.name}</span>
              <span className="block truncate text-[11px] text-mute">{me.type === 'admin' ? 'PENRO admin' : me.officeName}</span>
            </span>
          </Link>
          <button type="button" onClick={signOut} title="Sign out" aria-label="Sign out" className={`flex ${SIDE_BTN}`}>
            <LogOut className="size-[18px] shrink-0" />
            <span className={`truncate ${RAIL_HIDE}`}>Sign out</span>
          </button>
          <button type="button" onClick={toggle} aria-expanded={!collapsed} aria-controls="sidebar"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'}
            className={`hidden lg:flex ${SIDE_BTN}`}>
            {collapsed ? <PanelLeftOpen className="size-[18px] shrink-0" /> : <PanelLeftClose className="size-[18px] shrink-0" />}
            <span className={`truncate ${RAIL_HIDE}`}>Collapse</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-sidebar px-2 backdrop-blur-2xl lg:hidden print:hidden">
          <button ref={openerRef} type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="sidebar" aria-label="Open sidebar"
            className="grid size-10 place-items-center rounded-xl hover:bg-subtle">
            <Menu className="size-5" />
          </button>
          <span className="text-[15px] font-semibold tracking-tight">{current?.label ?? 'MOV Monitor'}</span>
        </header>
        {/* On desktop, Tabulation fills the screen so only its table scrolls. On phones every page scrolls normally */}
        <main className={`min-w-0 flex-1 overflow-y-auto print:overflow-visible ${fill ? 'lg:overflow-hidden' : ''}`}>
          <div className={`mx-auto w-full px-3 sm:px-6 ${fill ? 'max-w-none pb-3 pt-4 lg:flex lg:h-full lg:flex-col' : 'max-w-[1280px] pb-12 pt-4 lg:pt-6'}`}>{children}</div>
        </main>
      </div>
    </div>
  );
}