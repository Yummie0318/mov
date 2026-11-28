import { NextRequest, NextResponse } from 'next/server';
import { buildCheck } from '@/lib/check';
import { requireUser, scopeOf } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// GET /api/check?year=2026&month=11  -> rows with status, counts, drive index info
// A CENRO user only gets the rows of their own office.
export async function GET(req: NextRequest) {
  const g = await requireUser(req); if (g.error) return g.error;
  const year = Number(req.nextUrl.searchParams.get('year'));
  const month = Number(req.nextUrl.searchParams.get('month'));
  if (!(year > 2000) || !(month >= 1 && month <= 12)) return NextResponse.json({ error: 'year and month are required' }, { status: 400 });
  try {
    const c = await buildCheck(year, month);
    const office = scopeOf(g.user);
    if (!office) return NextResponse.json(c);
    const rows = c.rows.filter(r => r.office_code === office);
    const counts: Record<string, number> = {};
    for (const r of rows) counts[r.status] = (counts[r.status] || 0) + 1;
    return NextResponse.json({ ...c, rows, counts });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
