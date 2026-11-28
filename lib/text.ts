// Small helpers shared by the server and the browser.

export const OFFICE_NAMES: Record<string, string> = {
  PCAG: 'PENR Office', CAPA: 'CENRO Aparri', CALC: 'CENRO Alcala',
  CSMI: 'CENRO Sanchez Mira', CSOL: 'CENRO Solana', STUG: 'PENRO Sub-Office',
};
/** Tabs of the MOV check page, in display order */
export const OFFICE_TABS: { code: string; label: string }[] = [
  { code: 'PCAG', label: 'PENRO Cagayan' }, { code: 'CALC', label: 'CENRO Alcala' },
  { code: 'CAPA', label: 'CENRO Aparri' }, { code: 'CSOL', label: 'CENRO Solana' },
  { code: 'CSMI', label: 'CENRO Sanchez Mira' }, { code: 'STUG', label: 'Sub_Office' },
];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

/** lower-case, letters and digits only: 'C. S. Mira' -> 'csmira' */
export const nz = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

export const num = (s: unknown) => {
  const t = String(s ?? '').replace(/[,\s]/g, '');
  if (t === '' || t === '-') return 0;
  const v = parseFloat(t);
  return isNaN(v) ? 0 : v;
};

export function parseCSV(t: string): string[][] {
  const R: string[][] = []; let r: string[] = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { r.push(c); c = ''; }
    else if (ch === '\n') { r.push(c); R.push(r); r = []; c = ''; }
    else if (ch !== '\r') c += ch;
  }
  if (c !== '' || r.length) { r.push(c); R.push(r); }
  return R;
}

/** Drive file or folder ID from any Drive link */
export function driveId(s: string): string | null {
  const m = /\/d\/([-\w]{20,})|[?&]id=([-\w]{20,})|folders\/([-\w]{20,})/.exec(s || '');
  return m ? (m[1] || m[2] || m[3]) : null;
}

export const isCode = (s: unknown) => /^[A-Z]{1,2}\d{1,3}$/.test(String(s ?? ''));