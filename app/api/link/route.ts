import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { driveId, isCode, MONTHS } from '@/lib/text';
import { officeAllowed, requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// GET /api/link?link=...&month=11&office=CAPA  -> what the Drive index knows about that file
export async function GET(req: NextRequest) {
  const g = await requireUser(req); if (g.error) return g.error;
  const p = req.nextUrl.searchParams;
  const id = driveId(p.get('link') || '');
  if (!id) return NextResponse.json({ error: 'That does not look like a Drive link.' }, { status: 400 });
  const [f] = await q(`SELECT drive_file_id, file_name, web_view_link, folder_path, folder_code, file_code,
                              office_code, report_year, report_month, parse_status, is_deleted
                       FROM drive_files WHERE drive_file_id = $1`, [id]);
  if (!f) return NextResponse.json({ id, file: null });
  const month = Number(p.get('month')), office = p.get('office');
  const warnings: string[] = [];
  if (f.is_deleted) warnings.push('file is no longer in the MOV folders');
  if (f.report_month && f.report_month !== month) warnings.push('file month is ' + MONTHS[f.report_month - 1]);
  if (office && f.office_code && f.office_code !== office) warnings.push('file office is ' + f.office_code);
  if (f.file_code && f.folder_code && f.file_code !== f.folder_code) warnings.push(`name says ${f.file_code} but folder is ${f.folder_code}`);
  if (!f.folder_code) warnings.push('file sits outside its code folder and should be moved');
  return NextResponse.json({ id, file: f, code: f.folder_code || f.file_code || null, warnings });
}

// POST /api/link  { year, month, key, office, link, remarks, code?, text?, by? }
// Saves the link and remarks for one row. A confirmed code is also remembered for the wording.
export async function POST(req: NextRequest) {
  const g = await requireUser(req); if (g.error) return g.error;
  const { year, month, key, office, link, remarks, code, text } = await req.json();
  const by = g.user.full_name;
  if (!officeAllowed(g.user, office)) return NextResponse.json({ error: 'You can only save links for your own office.' }, { status: 403 });
  if (!(year > 2000) || !(month >= 1 && month <= 12) || !key || !office)
    return NextResponse.json({ error: 'year, month, key and office are required' }, { status: 400 });
  const l = String(link || '').trim() || null;
  const id = l ? driveId(l) : null;
  if (l && !id) return NextResponse.json({ error: 'That does not look like a Drive link.' }, { status: 400 });
  const c = isCode(code) ? code : null;
  await q(`INSERT INTO mov_links (year, month, row_key, office_code, indicator_code, drive_link, drive_file_id, remarks, saved_by, saved_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
           ON CONFLICT (year, month, row_key, office_code) DO UPDATE SET
             indicator_code = coalesce(EXCLUDED.indicator_code, mov_links.indicator_code),
             drive_link = EXCLUDED.drive_link, drive_file_id = EXCLUDED.drive_file_id,
             remarks = EXCLUDED.remarks, saved_by = EXCLUDED.saved_by, saved_at = now()`,
          [year, month, key, office, c, l, id, remarks || null, by || null]);
  if (c) await q(`INSERT INTO indicator_aliases (alias_norm, indicator_code, action, source, example_text, created_by, updated_at)
                  VALUES ($1, $2, 'code', 'link-confirmed', $3, $4, now())
                  ON CONFLICT (alias_norm) DO UPDATE SET indicator_code = EXCLUDED.indicator_code, action = 'code',
                    source = 'link-confirmed', created_by = EXCLUDED.created_by, updated_at = now()`,
                 [key, c, text || null, by || null]);
  return NextResponse.json({ ok: true });
}

// DELETE /api/link?year=&month=&key=&office=
export async function DELETE(req: NextRequest) {
  const g = await requireUser(req); if (g.error) return g.error;
  const p = req.nextUrl.searchParams;
  if (!officeAllowed(g.user, p.get('office'))) return NextResponse.json({ error: 'You can only change links of your own office.' }, { status: 403 });
  await q(`DELETE FROM mov_links WHERE year = $1 AND month = $2 AND row_key = $3 AND office_code = $4`,
          [Number(p.get('year')), Number(p.get('month')), p.get('key'), p.get('office')]);
  return NextResponse.json({ ok: true });
}
