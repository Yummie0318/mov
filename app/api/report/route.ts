import { NextRequest, NextResponse } from 'next/server';
import { pool, q } from '@/lib/db';
import { readReport, OfficeAlias } from '@/lib/report';
import { savePhysical, readPhysical } from '@/lib/storage';
import { requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/report?year=2026&month=11  -> downloads the physical report CSV uploaded for that month
export async function GET(req: NextRequest) {
  const g = await requireUser(req, { admin: true }); if (g.error) return g.error;
  const year = Number(req.nextUrl.searchParams.get('year'));
  const month = Number(req.nextUrl.searchParams.get('month'));
  if (!(year > 2000) || !(month >= 1 && month <= 12))
    return NextResponse.json({ error: 'year and month are required' }, { status: 400 });
  const csv = await readPhysical(year, month);
  if (csv === null) return NextResponse.json({
    error: 'No stored file for this month. Upload the physical report again to store a copy.' }, { status: 404 });
  const [p] = await q<{ file_name: string | null }>(
    'SELECT file_name FROM report_periods WHERE year = $1 AND month = $2', [year, month]);
  const name = (p?.file_name || `physical_${year}-${String(month).padStart(2, '0')}.csv`).replace(/[^\w.\- ]+/g, '_');
  return new NextResponse(csv, { headers: {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${name}"` } });
}

// POST /api/report  { year, month, fileName, csv, by }
// Reads the CSV export of the physical report and replaces that month's rows in Neon.
export async function POST(req: NextRequest) {
  const g = await requireUser(req, { admin: true }); if (g.error) return g.error;
  const { year, month, fileName, csv } = await req.json();
  const by = g.user.full_name;
  if (!(year > 2000) || !(month >= 1 && month <= 12) || typeof csv !== 'string' || !csv.length)
    return NextResponse.json({ error: 'year, month and csv are required' }, { status: 400 });

  const aliasRows = await q<{ alias_norm: string } & OfficeAlias>(
    `SELECT alias_norm, office_code, is_province_total FROM office_aliases`);
  const aliases = new Map(aliasRows.map(a => [a.alias_norm, a]));
  const rows = readReport(csv, aliases);
  if (!rows.length) return NextResponse.json({
    error: 'No rows with an accomplishment were found. Is this the CSV export of the CAG sheet of the physical report?' }, { status: 422 });

  const client = await pool().connect();
  try {
    await client.query('BEGIN');
    const { rows: [p] } = await client.query(
      `INSERT INTO report_periods (year, month, file_name, row_count, uploaded_by, imported_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (year, month) DO UPDATE SET file_name = EXCLUDED.file_name, row_count = EXCLUDED.row_count,
         uploaded_by = EXCLUDED.uploaded_by, imported_at = now()
       RETURNING id`, [year, month, fileName || null, rows.length, by || null]);
    await client.query('DELETE FROM accomplishments WHERE period_id = $1', [p.id]);
    await client.query(
      `INSERT INTO accomplishments (period_id, sheet_row, block_no, row_key, context_text, own_text, indicator_text,
          office_code, office_raw, accomp_this_month, province_total, cell_code, mov_cell_value)
       SELECT $1, x.sheet_row, x.block_no, x.row_key, x.context_text, x.own_text, x.indicator_text,
          x.office_code, x.office_raw, x.accomp_this_month, x.province_total, x.cell_code, x.mov_cell_value
       FROM jsonb_to_recordset($2::jsonb) AS x(sheet_row int, block_no int, row_key text, context_text text,
          own_text text, indicator_text text, office_code text, office_raw text, accomp_this_month numeric,
          province_total numeric, cell_code text, mov_cell_value text)`, [p.id, JSON.stringify(rows)]);
    // give remembered wordings that came without an example a readable one from this report
    await client.query(
      `UPDATE indicator_aliases a SET example_text = x.indicator_text
       FROM (SELECT DISTINCT ON (row_key) row_key, indicator_text FROM accomplishments WHERE period_id = $1) x
       WHERE a.alias_norm = x.row_key AND a.example_text IS NULL`, [p.id]);
    await client.query('COMMIT');
    // keep the uploaded file itself; the same month replaces the previous file
    let fileSaved = true;
    try { await savePhysical(year, month, csv); } catch { fileSaved = false; }
    return NextResponse.json({ ok: true, rows: rows.length, fileSaved });
  } catch (e) {
    await client.query('ROLLBACK');
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  } finally {
    client.release();
  }
}