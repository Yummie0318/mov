import { q } from './db';
import { buildCheck, type CheckRow, type Indicator, type Status } from './check';
import { OFFICE_NAMES } from './text';

/**
 * Counts of a group of check rows.
 *  found   = MOV found = Complete + Manual link + Misplaced (a misplaced file still has its link)
 *  right   = found in the right folder = Complete + Manual link
 *  review  = Code unknown + No folder yet (cannot be called found or missing yet)
 *  pct     = found / (found + No MOV): the share of the rows we could judge. Needs-review rows are left out.
 *  Ignored rows are never counted.
 */
export type Counts = { total: number; found: number; right: number; noMov: number; misplaced: number; review: number; pct: number | null };
export type Bar = Counts & { key: string; name: string };
export type Item = {
  id: string; office_code: string; code: string | null; text: string; ctx: string; accom: number;
  status: Status; folder_id: string | null; remarks: string | null; note: string | null;
  files: { name: string; url: string; path: string | null; folder_code: string | null }[];
  suggestions: Indicator[];
};
export type Dash = {
  year: number; month: number | null; hasReport: boolean;
  months: (Counts & { month: number })[];            // every month that has a physical report
  period: { file_name: string; row_count: number; imported_at: string; uploaded_by: string | null } | null;
  lastRun: { finished_at: string; cag_files: number; unparsed_files: number } | null;
  total: Counts; offices: Bar[]; programs: Bar[];
  followUp: Item[];                                   // No MOV rows
  review: Item[];                                     // Code unknown, No folder yet, Misplaced
};

const OFFICE_ORDER = ['PCAG', 'CALC', 'CAPA', 'CSOL', 'CSMI', 'STUG'];

function count(rows: { status: Status }[]): Counts {
  let total = 0, complete = 0, manual = 0, misplaced = 0, noMov = 0, review = 0;
  for (const r of rows) {
    if (r.status === 'Ignored') continue;
    total++;
    if (r.status === 'Complete') complete++;
    else if (r.status === 'Manual link') manual++;
    else if (r.status === 'Misplaced') misplaced++;
    else if (r.status === 'No MOV') noMov++;
    else review++;                                    // Code unknown, No folder yet
  }
  const found = complete + manual + misplaced, judged = found + noMov;
  return { total, found, right: complete + manual, noMov, misplaced, review, pct: judged ? Math.round(found * 1000 / judged) / 10 : null };
}

// buildCheck runs for every month, so keep the answer for a minute
type Check = Awaited<ReturnType<typeof buildCheck>>;
const cache = new Map<number, { at: number; list: { month: number; check: Check }[] }>();
async function checks(year: number) {
  const hit = cache.get(year);
  if (hit && Date.now() - hit.at < 60_000) return hit.list;
  const periods = await q<{ month: number }>(`SELECT month FROM report_periods WHERE year = $1 ORDER BY month`, [year]);
  const list = await Promise.all(periods.map(async p => ({ month: p.month, check: await buildCheck(year, p.month) })));
  cache.set(year, { at: Date.now(), list });
  return list;
}

const sortKey = (r: CheckRow) => {
  const o = OFFICE_ORDER.indexOf(r.office_code), m = /^([A-Z]+)(\d+)/.exec(r.code || '');
  return String(o < 0 ? 9 : o) + (m ? m[1] + m[2].padStart(4, '0') : 'zzz') + r.sheet_row.toString().padStart(6, '0');
};

export async function buildDashboard(year: number, month?: number | null, office: string | null = null): Promise<Dash> {
  // office = only that office's rows (CENRO user); null = every office (PENRO admin)
  const mine = (rows: CheckRow[]) => office ? rows.filter(r => r.office_code === office) : rows;
  const list = await checks(year);
  const months = list.map(x => ({ month: x.month, ...count(mine(x.check.rows)) }));
  const sel = list.find(x => x.month === month) ?? list[list.length - 1];
  const empty = count([]);
  if (!sel) {
    return { year, month: null, hasReport: false, months, period: null, lastRun: null, total: empty,
      offices: [], programs: [], followUp: [], review: [] };
  }

  const [inds, progs] = await Promise.all([
    q<{ code: string; program_id: number; folder_id: string | null }>(
      `SELECT code, program_id, drive_folder_id AS folder_id FROM indicators`),
    q<{ id: number; name: string }>(`SELECT id, name FROM programs WHERE id BETWEEN 1 AND 7 ORDER BY id`),
  ]);
  const byCode = new Map(inds.map(i => [i.code, i]));
  const rows = mine(sel.check.rows).filter(r => r.status !== 'Ignored');

  const toItem = (r: CheckRow): Item => ({
    id: r.id, office_code: r.office_code, code: r.code, text: r.text, ctx: r.ctx, accom: r.accom,
    status: r.status, folder_id: r.code ? byCode.get(r.code)?.folder_id ?? null : null,
    remarks: r.link?.remarks ?? null, note: r.note,
    files: r.files.map(f => ({ name: f.file_name, url: f.web_view_link, path: f.folder_path, folder_code: f.folder_code })),
    suggestions: r.suggestions,
  });
  const sorted = [...rows].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));

  return {
    year, month: sel.month, hasReport: true, months,
    period: (sel.check.period as Dash['period']) ?? null,
    lastRun: (sel.check.lastRun as Dash['lastRun']) ?? null,
    total: count(rows),
    offices: OFFICE_ORDER.filter(code => !office || code === office).map(code => ({ key: code, name: OFFICE_NAMES[code] || code, ...count(rows.filter(r => r.office_code === code)) })),
    programs: progs.map(p => ({ key: String(p.id), name: `${p.id}. ${p.name}`,
      ...count(rows.filter(r => r.code && byCode.get(r.code)?.program_id === p.id)) })),
    followUp: sorted.filter(r => r.status === 'No MOV').map(toItem),
    review: sorted.filter(r => ['Code unknown', 'No folder yet', 'Misplaced'].includes(r.status)).map(toItem),
  };
}