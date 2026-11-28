import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { checkPassword, hashPassword, passwordProblem, requireUser, setSessionCookie, type User } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/auth/password { current, next } -> change my own password (signs out my other browsers)
export async function POST(req: NextRequest) {
  const g = await requireUser(req); if (g.error) return g.error;
  const { current, next } = await req.json().catch(() => ({}));
  const bad = passwordProblem(next);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  const [row] = await q<{ password_hash: string }>(`SELECT password_hash FROM users WHERE id = $1`, [g.user.id]);
  if (!row || !(await checkPassword(String(current || ''), row.password_hash)))
    return NextResponse.json({ error: 'Your current password is wrong.' }, { status: 400 });
  const [u] = await q<User>(
    `UPDATE users SET password_hash = $2, token_version = token_version + 1, updated_at = now() WHERE id = $1
     RETURNING id, email, full_name, user_type, office_code, is_active, token_version`, [g.user.id, await hashPassword(next)]);
  const res = NextResponse.json({ ok: true });
  await setSessionCookie(res, req, u);           // keep this browser signed in
  return res;
}
