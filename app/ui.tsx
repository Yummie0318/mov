/** Shared page header: large Apple-style title with a short description. */
export function PageHeader({ title, children, actions }: { title: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        <h1 className="text-[30px] font-semibold tracking-tight sm:text-[34px]">{title}</h1>
        {children && <p className="mt-2 text-[15px] text-mute">{children}</p>}
      </div>
      {actions}
    </header>
  );
}

export function Toast({ children }: { children: React.ReactNode }) {
  return <div role="status" className="fixed bottom-6 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-full bg-ink/90 px-5 py-2.5 text-[14px] text-canvas shadow-2xl backdrop-blur-xl">{children}</div>;
}

export const badgeClass = (status: string) =>
  'badge ' + (['No MOV', 'Code unknown'].includes(status) ? 'badge-bad'
    : ['Misplaced', 'No folder yet'].includes(status) ? 'badge-warn'
    : ['Complete', 'Manual link'].includes(status) ? 'badge-ok' : 'badge-gray');
