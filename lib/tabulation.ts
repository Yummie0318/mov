import { q } from './db';
import { buildCheck } from './check';
import { driveId } from './text';

export type Mov = { id: string | null; name: string; url: string; misplaced: boolean };
export type Cell = { target: number | null; accomplish: number | null; movs: Mov[] };
export type Tabulation = {
  programs: { id: number; name: string }[];
  indicators: { code: string; name: string; program_id: number; folder_id: string | null }[];
  cells: Record<string, Cell>;          // key: CODE|OFFICE|MONTH
  months: number[];                     // months that have a physical report uploaded
  unknownRows: number;                  // report rows without a code yet (not shown)
};

const stripExt = (s: string) => s.replace(/\.(pdf|jpe?g|png|docx?|xlsx?|zip|rar)$/i, '');

/**
 * Rows    = indicator folders of the 7 main Drive folders (sub-folders are not rows).
 *           folder_id = the Google Drive ID of the code folder, so the page can link to it.
 * MOV     = every Drive file whose name says that code + office + month (wherever it is saved).
 * Target  = "Accom this month" of the uploaded physical report.
 * Accomplish = the quantity written in the MOV file names (drive_files.remarks_qty), e.g. ...PCAG.14 -> 14.
 */
export async function buildTabulation(year: number, office: string | null = null): Promise<Tabulation> {
  // office = only that office's figures (CENRO user); null = every office (PENRO admin)
  const [programs, indicators, files, periods] = await Promise.all([
    q<{ id: number; name: string }>(`SELECT id, name FROM programs WHERE id BETWEEN 1 AND 7 ORDER BY id`),
    q<{ code: string; name: string; program_id: number; folder_id: string | null }>(
      `SELECT i.code, i.program_id, i.drive_folder_id AS folder_id,
              coalesce(i.folder_name, i.tabulation_text, i.code) AS name
       FROM indicators i
       JOIN drive_folders d ON d.drive_folder_id = i.drive_folder_id AND NOT d.is_deleted
       WHERE i.program_id BETWEEN 1 AND 7
       ORDER BY i.program_id, i.prefix, i.num`),
    q<{ drive_file_id: string; file_name: string; web_view_link: string; file_code: string;
        office_code: string; report_month: number; is_misplaced: boolean; remarks_qty: string | null }>(
      `SELECT drive_file_id, file_name, web_view_link, file_code, office_code, report_month, is_misplaced, remarks_qty
       FROM drive_files
       WHERE NOT is_deleted AND report_year = $1 AND file_code IS NOT NULL AND office_code IS NOT NULL
         AND ($2::text IS NULL OR office_code = $2)
       ORDER BY file_name`, [year, office]),
    q<{ month: number }>(`SELECT month FROM report_periods WHERE year = $1 ORDER BY month`, [year]),
  ]);

  const cells: Record<string, Cell> = {};
  const cell = (code: string, office: string, m: number) => {
    const k = `${code}|${office}|${m}`;
    if (!cells[k]) cells[k] = { target: null, accomplish: null, movs: [] };
    return cells[k];
  };

  const addQty = (x: Cell, qty: string | null) => {
    if (qty !== null && qty !== undefined && qty !== '') x.accomplish = (x.accomplish || 0) + Number(qty);
  };
  for (const f of files) {
    const x = cell(f.file_code, f.office_code, f.report_month);
    x.movs.push({ id: f.drive_file_id, name: stripExt(f.file_name), url: f.web_view_link, misplaced: f.is_misplaced });
    addQty(x, f.remarks_qty);
  }
  const byId = new Map(files.map(f => [f.drive_file_id, f]));

  const checks = await Promise.all(periods.map(p => buildCheck(year, p.month)));
  let unknownRows = 0;
  checks.forEach((c, i) => {
    const m = periods[i].month;
    for (const r of c.rows) {
      if (office && r.office_code !== office) continue;
      if (!r.code) { if (r.status === 'Code unknown') unknownRows++; continue; }
      const x = cell(r.code, r.office_code, m);
      x.target = (x.target || 0) + r.accom;
      const link = r.link?.drive_link;                         // link pasted by hand in the MOV check page
      if (link) {
        const id = driveId(link);
        if (!x.movs.some(v => v.url === link || (id && v.id === id))) {
          const f = id ? byId.get(id) : undefined;
          x.movs.push({ id, name: f ? stripExt(f.file_name) : 'MOV link', url: link, misplaced: false });
          if (f) addQty(x, f.remarks_qty);
        }
      }
    }
  });

  return { programs, indicators, cells, months: periods.map(p => p.month), unknownRows };
}