import { q } from './db';
import { nz } from './text';

export type Status = 'No MOV' | 'Code unknown' | 'Misplaced' | 'No folder yet' | 'Manual link' | 'Complete' | 'Ignored';
export const PROBLEMS: Status[] = ['No MOV', 'Code unknown', 'Misplaced', 'No folder yet'];

export type DriveFile = {
  drive_file_id: string; file_name: string; web_view_link: string; folder_path: string | null;
  folder_code: string | null; file_code: string | null; office_code: string | null;
  report_year: number; report_month: number; remarks_qty: string | null;
};
// folder_id = Google Drive ID of the indicator's code folder (indicators.drive_folder_id), used for the clickable code badge
export type Indicator = { code: string; name: string; folder_id?: string | null };
export type CheckRow = {
  id: string; sheet_row: number; row_key: string; text: string; ctx: string;
  office_code: string; accom: number; note: string | null;
  code: string | null; code_source: 'memory' | 'sheet' | null; status: Status;
  files: DriveFile[]; suggestions: Indicator[];
  link: { drive_link: string | null; remarks: string | null; saved_by: string | null; saved_at: string } | null;
};

const tok = (s: string) => new Set((s || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2));

function suggest(text: string, ctx: string, inds: { code: string; name: string; t: Set<string> }[]): Indicator[] {
  const a = tok(text + ' ' + ctx);
  if (a.size < 2) return [];
  const L: [number, Indicator][] = [];
  for (const i of inds) {
    let n = 0; a.forEach(w => { if (i.t.has(w)) n++; });
    const sc = n / (a.size + i.t.size - n);
    if (sc >= 0.22) L.push([sc, { code: i.code, name: i.name }]);
  }
  return L.sort((x, y) => y[0] - x[0]).slice(0, 3).map(x => x[1]);
}

export async function buildCheck(year: number, month: number) {
  const [period] = await q(`SELECT id, file_name, row_count, imported_at, uploaded_by
                            FROM report_periods WHERE year = $1 AND month = $2`, [year, month]);
  const [lastRun] = await q(`SELECT finished_at, cag_files, unparsed_files FROM sync_runs
                             WHERE kind = 'drive' AND status = 'ok' ORDER BY id DESC LIMIT 1`);
  const indRows = await q<{ code: string; name: string; folder_id: string | null }>(
    `SELECT code, drive_folder_id AS folder_id, coalesce(folder_name, tabulation_text, code) AS name FROM indicators
     WHERE is_active ORDER BY prefix, num`);
  const inds = indRows.map(i => ({ ...i, t: tok(i.name) }));
  const base = { period: period || null, lastRun: lastRun || null, indicators: indRows };
  if (!period) return { ...base, rows: [] as CheckRow[], counts: {} as Record<string, number> };

  const [acc, aliases, links, rules, files] = await Promise.all([
    q(`SELECT id, sheet_row, row_key, indicator_text, context_text, own_text, office_code,
              accomp_this_month::float AS accom, block_no, province_total::float AS prov, cell_code
       FROM accomplishments WHERE period_id = $1 ORDER BY sheet_row`, [period.id]),
    q<{ alias_norm: string; indicator_code: string | null; action: string }>(
      `SELECT alias_norm, indicator_code, action FROM indicator_aliases`),
    q(`SELECT row_key, office_code, drive_link, remarks, saved_by, saved_at, indicator_code
       FROM mov_links WHERE year = $1 AND month = $2`, [year, month]),
    q<{ kind: string; value: string }>(`SELECT kind, value FROM app_rules`),
    q<DriveFile>(`SELECT drive_file_id, file_name, web_view_link, folder_path, folder_code, file_code,
                         office_code, report_year, report_month, remarks_qty
                  FROM drive_files WHERE NOT is_deleted AND report_year = $1 AND report_month = $2`, [year, month]),
  ]);

  const memory = new Map(aliases.map(a => [a.alias_norm, a]));
  const linkMap = new Map(links.map(l => [l.row_key + '|' + l.office_code, l]));
  const rule = (k: string) => new Set(rules.filter(r => r.kind === k).map(r => r.value));
  const EXCLUDE = rule('exclude_row'), SUB = rule('sub_row'), PENRO_ONLY = rule('penro_only_code');
  const fileIdx = new Map<string, DriveFile[]>();
  for (const f of files) if (f.file_code && f.office_code) {
    const k = f.file_code + '|' + f.office_code;
    fileIdx.set(k, [...(fileIdx.get(k) || []), f]);
  }

  const codeOf = (r: { row_key: string; cell_code: string | null }) => {
    const m = memory.get(r.row_key);
    if (m) return { code: m.action === 'code' ? m.indicator_code : m.action === 'no_folder' ? 'NONE' : 'IGNORE', src: 'memory' as const };
    if (r.cell_code) return { code: r.cell_code, src: 'sheet' as const };
    return { code: null, src: null };
  };

  const rows: CheckRow[] = [];
  const seenBlock = new Set<number>();
  for (const a of acc) {
    if (SUB.has(nz(a.own_text))) continue;                                       // breakdown lines
    if (!a.own_text && EXCLUDE.has(nz(a.context_text))) continue;
    if (EXCLUDE.has(nz(a.indicator_text))) continue;                             // consolidating rows
    const { code, src } = codeOf(a);
    let office = a.office_code, accom = a.accom, note: string | null = null, id = String(a.id);
    if (code && PENRO_ONLY.has(code)) {                                         // one PENR Office row for the province total
      if (seenBlock.has(a.block_no) || !(a.prov > 0)) continue;
      seenBlock.add(a.block_no);
      office = 'PCAG'; accom = a.prov; id = 'b' + a.block_no;
      note = 'PENR Office uploads the total for the province';
    }
    const L = linkMap.get(a.row_key + '|' + office) || null;
    let status: Status; let found: DriveFile[] = [];
    if (code === 'IGNORE') status = 'Ignored';
    else if (L?.drive_link) status = 'Manual link';
    else if (code === 'NONE') status = 'No folder yet';
    else if (!code) status = 'Code unknown';
    else {
      found = fileIdx.get(code + '|' + office) || [];
      status = !found.length ? 'No MOV' : found.every(f => f.folder_code !== code) ? 'Misplaced' : 'Complete';
    }
    if (L?.drive_link && code && code !== 'NONE') found = fileIdx.get(code + '|' + office) || [];
    rows.push({
      id, sheet_row: a.sheet_row, row_key: a.row_key, text: a.indicator_text, ctx: a.context_text,
      office_code: office, accom, note,
      code: code === 'NONE' || code === 'IGNORE' ? null : code, code_source: src, status, files: found,
      suggestions: status === 'Code unknown' ? suggest(a.indicator_text, a.context_text, inds) : [],
      link: L ? { drive_link: L.drive_link, remarks: L.remarks, saved_by: L.saved_by, saved_at: L.saved_at } : null,
    });
  }
  const counts: Record<string, number> = {};
  for (const r of rows) counts[r.status] = (counts[r.status] || 0) + 1;
  return { ...base, rows, counts };
}
