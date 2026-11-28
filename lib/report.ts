import { nz, num, parseCSV } from './text';

export type OfficeAlias = { office_code: string | null; is_province_total: boolean };

export type ReportRow = {
  sheet_row: number;        // 1-based line in the CSV / Sheet
  block_no: number;         // indicator block (starts at a "Cagayan" row)
  context_text: string;     // column A of the province row
  own_text: string;         // column B of the province row
  indicator_text: string;   // wording used for display and memory
  row_key: string;          // nz(context) + '|' + nz(wording)  -> memory key
  office_code: string;
  office_raw: string;
  accomp_this_month: number;
  province_total: number;
  cell_code: string | null; // code from a filename typed in the MOV cells
  mov_cell_value: string | null;
};

function codeOfName(m: string): string | null {
  const x = /^\s*([A-Za-z]{1,2})\s*\.?\s*(\d{1,3})[A-Za-z]?\s*\./.exec(m);
  return x && /\.\s*CAG\s*\./i.test(m) ? x[1].toUpperCase() + parseInt(x[2], 10) : null;
}

/**
 * Reads the CSV export of the CAG sheet of the Consolidated Physical Accomplishment Report.
 * Returns every office row with "Accom this month" (column J) above 0.
 * Rules (excluded rows, breakdown rows, PENRO-only codes) are applied later, when checking,
 * so a rule change needs no re-upload.
 */
export function readReport(text: string, aliases: Map<string, OfficeAlias>): ReportRow[] {
  const T = parseCSV(text);
  type Block = { c0: string; c1: string; prov: number; below: string; offs: Omit<ReportRow, 'block_no' | 'context_text' | 'own_text' | 'indicator_text' | 'row_key' | 'province_total'>[] };
  const blocks: Block[] = [];
  let b: Block | null = null;
  T.forEach((raw, i) => {
    if (i < 4) return;
    const r = raw.concat(Array(14).fill(''));
    const c0 = r[0].trim(), c1 = r[1].trim(), officeRaw = r[2].trim();
    const a = aliases.get(nz(officeRaw));
    if (a?.is_province_total) { b = { c0, c1, prov: num(r[9]), below: '', offs: [] }; blocks.push(b); return; }
    if (!b) return;
    if (c1 && !b.below && a?.office_code === 'PCAG') b.below = c1;
    if (!a || !a.office_code) return;
    const names = r.slice(13).filter(x => /CAG/i.test(x));
    b.offs.push({
      sheet_row: i + 1, office_code: a.office_code, office_raw: officeRaw,
      accomp_this_month: num(r[9]),
      cell_code: names.map(codeOfName).find(Boolean) || null,
      mov_cell_value: names.join('\n') || null,
    });
  });
  const rows: ReportRow[] = [];
  blocks.forEach((blk, n) => {
    const wording = blk.c1 || blk.below;
    const text = wording || blk.c0;
    for (const o of blk.offs) {
      if (!(o.accomp_this_month > 0)) continue;
      rows.push({ ...o, block_no: n, context_text: blk.c0, own_text: blk.c1, indicator_text: text,
        row_key: nz(blk.c0) + '|' + nz(wording), province_total: blk.prov });
    }
  });
  return rows;
}