import { NextRequest, NextResponse } from 'next/server';
import { buildTabulation } from '@/lib/tabulation';
import { requireUser, scopeOf } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// GET /api/tabulation?year=2026  -> indicators of the 7 main folders + target / accomplish / MOV per office and month
// A CENRO user only gets the figures of their own office.
export async function GET(req: NextRequest) {
  const g = await requireUser(req); if (g.error) return g.error;
  const year = Number(req.nextUrl.searchParams.get('year'));
  if (!(year > 2000)) return NextResponse.json({ error: 'year is required' }, { status: 400 });
  try {
    return NextResponse.json(await buildTabulation(year, scopeOf(g.user)));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
