import { NextRequest, NextResponse } from 'next/server';
import { syncStatus } from '@/lib/sync';
import { requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// GET /api/sync -> is the n8n Drive indexer running right now, and when did it last finish
export async function GET(req: NextRequest) {
  const g = await requireUser(req); if (g.error) return g.error;
  try {
    return NextResponse.json(await syncStatus(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
