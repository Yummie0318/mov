import { NextRequest, NextResponse } from 'next/server';
import { buildDashboard } from '@/lib/dashboard';
import { requireUser, scopeOf } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// GET /api/dashboard?year=2026&month=11  -> totals, offices, programs, months, follow-up list and review queue
// (month is optional: the latest month that has a physical report is used)
// A CENRO user only gets the rows of their own office.
export async function GET(req: NextRequest) {
  const g = await requireUser(req); if (g.error) return g.error;
  const year = Number(req.nextUrl.searchParams.get('year'));
  const m = req.nextUrl.searchParams.get('month');
  if (!(year > 2000)) return NextResponse.json({ error: 'year is required' }, { status: 400 });
  try {
    return NextResponse.json(await buildDashboard(year, m ? Number(m) : null, scopeOf(g.user)));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
