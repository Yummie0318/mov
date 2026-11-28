import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { nz, isCode } from '@/lib/text';
import { requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const g = await requireUser(req, { admin: true }); if (g.error) return g.error;
  return NextResponse.json({ rows: await q(`SELECT id, kind, value, note, created_at FROM app_rules ORDER BY kind, value`) });
}

// POST /api/rules { kind, value, note }
export async function POST(req: NextRequest) {
  const g = await requireUser(req, { admin: true }); if (g.error) return g.error;
  const { kind, value, note } = await req.json();
  if (!['exclude_row', 'sub_row', 'penro_only_code'].includes(kind)) return NextResponse.json({ error: 'unknown rule kind' }, { status: 400 });
  const v = kind === 'penro_only_code' ? String(value || '').trim().toUpperCase() : nz(value);
  if (!v || (kind === 'penro_only_code' && !isCode(v))) return NextResponse.json({ error: 'value is required (a code like L6 for PENR Office-only rules)' }, { status: 400 });
  await q(`INSERT INTO app_rules (kind, value, note) VALUES ($1, $2, $3)
           ON CONFLICT (kind, value) DO UPDATE SET note = EXCLUDED.note`, [kind, v, note || null]);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const g = await requireUser(req, { admin: true }); if (g.error) return g.error;
  await q(`DELETE FROM app_rules WHERE id = $1`, [Number(req.nextUrl.searchParams.get('id'))]);
  return NextResponse.json({ ok: true });
}
