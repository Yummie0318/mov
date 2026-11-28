import { NextRequest, NextResponse } from 'next/server';
import { currentUser, toMe } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/auth/me -> the signed-in person (type, office) or 401
export async function GET(req: NextRequest) {
  try {
    const u = await currentUser(req);
    if (!u) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
    return NextResponse.json({ me: toMe(u) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
