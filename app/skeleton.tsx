/** Grey pulsing placeholders shown while a page is loading. Each one mirrors the layout of its page. */

export function Sk({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-ink/10 motion-reduce:animate-none ${className}`} />;
}

/** Tells screen readers that something is loading, and hides the grey boxes from them. */
function Loading({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return <div role="status" aria-busy="true" className={className}>
    <span className="sr-only">Loading…</span>
    {children}
  </div>;
}

const WIDTHS = ['w-4/5', 'w-3/5', 'w-11/12', 'w-1/2', 'w-3/4', 'w-2/3'];
const width = (n: number) => WIDTHS[n % WIDTHS.length];

export function TableSkeleton({ rows = 8, cols = 5, className = '' }: { rows?: number; cols?: number; className?: string }) {
  const grid = { gridTemplateColumns: `2fr repeat(${cols - 1}, minmax(0, 1fr))` };
  return <Loading className={`card overflow-hidden ${className}`}>
    <div className="grid gap-4 border-b border-line px-3 py-2.5" style={grid}>
      {Array.from({ length: cols }, (_, c) => <Sk key={c} className="h-3 w-1/2" />)}
    </div>
    {Array.from({ length: rows }, (_, r) => <div key={r} className="grid items-center gap-4 border-b border-line px-3 py-3 last:border-b-0" style={grid}>
      {Array.from({ length: cols }, (_, c) => <Sk key={c} className={`h-3.5 ${width(r + c)}`} />)}
    </div>)}
  </Loading>;
}

export function DashboardSkeleton() {
  return <Loading className="space-y-3">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[0, 1, 2, 3].map(n => <div key={n} className="card space-y-2 p-3">
        <Sk className="h-3 w-20" /><Sk className="h-7 w-16" /><Sk className={`h-3 ${width(n)}`} />
      </div>)}
    </div>
    <div className="grid gap-3 lg:grid-cols-2">
      {[0, 1].map(n => <div key={n} className="card p-3">
        <Sk className="mb-4 h-3.5 w-40" />
        <div className="space-y-3">{[0, 1, 2, 3, 4, 5].map(r => <div key={r} className="flex items-center gap-3">
          <div className="w-28 sm:w-40"><Sk className={`h-3 ${width(r + n)}`} /></div>
          <Sk className="h-2.5 flex-1 !rounded-full" /><Sk className="h-3 w-16" />
        </div>)}</div>
      </div>)}
    </div>
    <div className="card p-3">
      <Sk className="mb-3 h-3.5 w-36" />
      <div className="flex h-28 items-end gap-3">{['h-1/2', 'h-2/3', 'h-3/5', 'h-4/5', 'h-3/4', 'h-full', 'h-2/3', 'h-1/2'].map((h, n) => <Sk key={n} className={`flex-1 ${h}`} />)}</div>
    </div>
    <TableSkeleton rows={5} cols={4} />
  </Loading>;
}

export function TabulationSkeleton() {
  return <Loading className="card min-h-0 flex-1 overflow-hidden">
    <div className="flex h-[72px] items-center gap-4 border-b border-line bg-subtle px-3">
      <Sk className="h-3.5 w-44 shrink-0 sm:w-64" />
      {Array.from({ length: 10 }, (_, c) => <Sk key={c} className="h-3.5 w-20 shrink-0" />)}
    </div>
    {Array.from({ length: 14 }, (_, r) => <div key={r} className="flex items-center gap-4 border-b border-line px-3 py-3">
      <div className="w-44 shrink-0 sm:w-64"><Sk className={`h-3.5 ${width(r)}`} /></div>
      {Array.from({ length: 10 }, (_, c) => <div key={c} className="w-20 shrink-0"><Sk className={`mx-auto h-3.5 ${(r + c) % 3 ? 'w-8' : 'w-14'}`} /></div>)}
    </div>)}
  </Loading>;
}

export function CheckSkeleton() {
  return <Loading className="mt-4 space-y-3">
    <div className="flex flex-wrap justify-between gap-3"><Sk className="h-8 w-full max-w-md !rounded-lg" /><Sk className="h-8 w-28 !rounded-lg" /></div>
    <div className="flex flex-wrap gap-1.5">{['w-24', 'w-20', 'w-28', 'w-20', 'w-24', 'w-20'].map((w, n) => <Sk key={n} className={`h-7 !rounded-full ${w}`} />)}</div>
    <TableSkeleton rows={7} cols={5} />
  </Loading>;
}

/** Whole content area, used while the signed-in person is still loading. */
export function PageSkeleton({ path }: { path: string }) {
  const title = <Sk className="mb-4 h-7 w-40" />;
  if (path.startsWith('/tabulation')) return <>
    {title}
    <div className="mb-3 flex gap-2"><Sk className="h-8 w-64 !rounded-lg" /><Sk className="h-8 w-48 !rounded-lg" /></div>
    <TabulationSkeleton />
  </>;
  if (path.startsWith('/dashboard')) return <>{title}<DashboardSkeleton /></>;
  if (path === '/') return <>{title}<Sk className="h-14 w-full !rounded-2xl" /><CheckSkeleton /></>;
  return <>{title}<TableSkeleton rows={8} cols={5} /></>;
}
