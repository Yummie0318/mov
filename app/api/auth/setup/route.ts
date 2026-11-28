import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { ensureUsers, hashPassword, passwordProblem, setSessionCookie, toMe, type User } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/auth/setup -> { needed: true } while there is no account yet
export async function GET() {
  try {
    await ensureUsers();
    const [r] = await q<{ n: number }>(`SELECT count(*)::int AS n FROM users`);
    return NextResponse.json({ needed: r.n === 0 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// POST /api/auth/setup { name, email, password } -> creates the first PENRO admin (only while the table is empty)
export async function POST(req: NextRequest) {
  const { name, email, password } = await req.json().catch(() => ({}));
  const e = String(email || '').trim().toLowerCase(), n = String(name || '').trim();
  if (!n || !/^\S+@\S+\.\S+$/.test(e)) return NextResponse.json({ error: 'Enter a name and a valid email.' }, { status: 400 });
  const bad = passwordProblem(password);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  try {
    await ensureUsers();
    const hash = await hashPassword(password);
    const [u] = await q<User>(
      `INSERT INTO users (email, full_name, password_hash, user_type, office_code)
       SELECT $1, $2, $3, 'admin', NULL WHERE NOT EXISTS (SELECT 1 FROM users)
       RETURNING id, email, full_name, user_type, office_code, is_active, token_version`, [e, n, hash]);
    if (!u) return NextResponse.json({ error: 'An admin account already exists. Sign in instead.' }, { status: 409 });
    const res = NextResponse.json({ ok: true, me: toMe(u) });
    await setSessionCookie(res, req, u);
    return res;
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
