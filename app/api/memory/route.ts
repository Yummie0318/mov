import { NextRequest, NextResponse } from 'next/server';
import { pool, q } from '@/lib/db';
import { driveId, isCode } from '@/lib/text';
import { requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// GET /api/memory -> backup of everything learned (codes, links, rules) as JSON
export async function GET(req: NextRequest) {
  const g = await requireUser(req, { admin: true }); if (g.error) return g.error;
  const [aliases, links, rules] = await Promise.all([
    q(`SELECT * FROM indicator_aliases ORDER BY alias_norm`),
    q(`SELECT * FROM mov_links ORDER BY year, month, row_key`),
    q(`SELECT kind, value, note FROM app_rules ORDER BY kind, value`),
  ]);
  return new NextResponse(JSON.stringify({ exported_at: new Date().toISOString(), aliases, links, rules }, null, 1), {
    headers: { 'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="mov_memory_${new Date().toISOString().slice(0, 10)}.json"` },
  });
}

// POST /api/memory { year, data, by }
// Imports "mov_learned.json" downloaded from the old MOV check page:
//   { learned: { "<key>": { code } }, links: { "<month>|<key>|<office>": { link, remark, code } } }
// Existing entries in Neon are kept (the page file never overwrites them).
export async function POST(req: NextRequest) {
  const g = await requireUser(req, { admin: true }); if (g.error) return g.error;
  const { year = 2026, data } = await req.json();
  const by = g.user.full_name;
  if (!data || (typeof data.learned !== 'object' && typeof data.links !== 'object'))
    return NextResponse.json({ error: 'This is not a mov_learned.json file from the MOV check page.' }, { status: 400 });
  const client = await pool().connect();
  let codes = 0, links = 0;
  try {
    await client.query('BEGIN');
    for (const [key, v] of Object.entries<{ code?: string; by?: string }>(data.learned || {})) {
      const code = v?.code;
      const action = code === 'NONE' ? 'no_folder' : isCode(code) ? 'code' : null;
      if (!action) continue;
      const r = await client.query(
        `INSERT INTO indicator_aliases (alias_norm, indicator_code, action, source, created_by)
         VALUES ($1, $2, $3, 'page-import', $4) ON CONFLICT (alias_norm) DO NOTHING`,
        [key, action === 'code' ? code : null, action, v.by || by || null]);
      codes += r.rowCount || 0;
    }
    for (const [k, v] of Object.entries<{ link?: string; remark?: string; code?: string }>(data.links || {})) {
      const parts = k.split('|');                        // month | context | wording | office
      if (parts.length < 4) continue;
      const month = Number(parts[0]), office = parts[parts.length - 1], key = parts.slice(1, -1).join('|');
      if (!(month >= 1 && month <= 12) || !office) continue;
      const link = (v?.link || '').trim() || null;
      const r = await client.query(
        `INSERT INTO mov_links (year, month, row_key, office_code, indicator_code, drive_link, drive_file_id, remarks, saved_by)
         SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9 WHERE EXISTS (SELECT 1 FROM offices WHERE code = $4)
         ON CONFLICT (year, month, row_key, office_code) DO NOTHING`,
        [year, month, key, office, isCode(v?.code) ? v.code : null, link, link ? driveId(link) : null, v?.remark || null, by || 'page-import']);
      links += r.rowCount || 0;
    }
    await client.query('COMMIT');
    return NextResponse.json({ ok: true, codes, links });
  } catch (e) {
    await client.query('ROLLBACK');
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  } finally {
    client.release();
  }
}
