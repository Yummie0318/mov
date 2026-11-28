import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { isCode } from '@/lib/text';
import { requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// GET /api/alias -> every remembered wording
export async function GET(req: NextRequest) {
  const g = await requireUser(req, { admin: true }); if (g.error) return g.error;
  const rows = await q(`SELECT a.alias_norm, a.indicator_code, a.action, a.source, a.example_text, a.created_by,
                               a.updated_at, i.folder_name
                        FROM indicator_aliases a LEFT JOIN indicators i ON i.code = a.indicator_code
                        ORDER BY a.updated_at DESC`);
  return NextResponse.json({ rows });
}

// POST /api/alias  { key, action: 'code'|'no_folder'|'ignore', code?, example?, by? }
export async function POST(req: NextRequest) {
  const g = await requireUser(req); if (g.error) return g.error;
  const { key, action = 'code', code, example } = await req.json();
  const by = g.user.full_name;
  if (!key || !['code', 'no_folder', 'ignore'].includes(action)) return NextResponse.json({ error: 'key and a valid action are required' }, { status: 400 });
  const c = action === 'code' ? String(code || '').trim().toUpperCase() : null;
  if (action === 'code') {
    if (!isCode(c)) return NextResponse.json({ error: `"${code}" is not a code like G18 or S86` }, { status: 400 });
    const known = await q(`SELECT count(*)::int AS n, bool_or(code = $1) AS hit FROM indicators`, [c]);
    if (known[0].n > 0 && !known[0].hit) return NextResponse.json({ error: `${c} has no folder in the Drive index` }, { status: 400 });
  }
  await q(`INSERT INTO indicator_aliases (alias_norm, indicator_code, action, source, example_text, created_by, updated_at)
           VALUES ($1, $2, $3, 'checker', $4, $5, now())
           ON CONFLICT (alias_norm) DO UPDATE SET indicator_code = EXCLUDED.indicator_code, action = EXCLUDED.action,
             source = 'checker', example_text = coalesce(EXCLUDED.example_text, indicator_aliases.example_text),
             created_by = EXCLUDED.created_by, updated_at = now()`, [key, c, action, example || null, by || null]);
  return NextResponse.json({ ok: true });
}

// DELETE /api/alias?key=...  -> forget a wording
export async function DELETE(req: NextRequest) {
  const g = await requireUser(req); if (g.error) return g.error;
  const key = req.nextUrl.searchParams.get('key');
  if (!key) return NextResponse.json({ error: 'key is required' }, { status: 400 });
  await q(`DELETE FROM indicator_aliases WHERE alias_norm = $1`, [key]);
  return NextResponse.json({ ok: true });
}
