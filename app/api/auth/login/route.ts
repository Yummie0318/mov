import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { checkPassword, ensureUsers, setSessionCookie, toMe, type User } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// After 5 wrong passwords for an email, wait 5 minutes.
const fails = new Map<string, { n: number; until: number }>();
const LIMIT = 5, LOCK_MS = 5 * 60_000;

// POST /api/auth/login { email, password }
export async function POST(req: NextRequest) {
  const { email, password } = await req.json().catch(() => ({}));
  const e = String(email || '').trim().toLowerCase();
  if (!e || !password) return NextResponse.json({ error: 'Enter your email and password.' }, { status: 400 });

  const f = fails.get(e);
  if (f && f.until > Date.now()) {
    const min = Math.ceil((f.until - Date.now()) / 60_000);
    return NextResponse.json({ error: `Too many wrong passwords. Try again in ${min} minute${min > 1 ? 's' : ''}.` }, { status: 429 });
  }

  try {
    await ensureUsers();
    const [u] = await q<User & { password_hash: string }>(
      `SELECT id, email, full_name, user_type, office_code, is_active, token_version, password_hash
       FROM users WHERE lower(email) = $1`, [e]);
    const good = u ? await checkPassword(String(password), u.password_hash) : false;
    if (!u || !good) {
      const n = (f && f.until <= Date.now() && f.n >= LIMIT ? 0 : f?.n || 0) + 1;
      fails.set(e, { n, until: n >= LIMIT ? Date.now() + LOCK_MS : 0 });
      return NextResponse.json({ error: 'Wrong email or password.' }, { status: 401 });
    }
    if (!u.is_active) return NextResponse.json({ error: 'This account is turned off. Ask the PENRO admin.' }, { status: 403 });
    fails.delete(e);
    await q(`UPDATE users SET last_login_at = now() WHERE id = $1`, [u.id]);
    const res = NextResponse.json({ ok: true, me: toMe(u) });
    await setSessionCookie(res, req, u);
    return res;
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
