import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { hashPassword, OFFICE_CODES, passwordProblem, requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const LIST = `SELECT id, email, full_name, user_type, office_code, is_active, created_at, last_login_at FROM users`;

/** Checks the form; returns the clean values or an error message. */
function clean(b: Record<string, unknown>, isNew: boolean) {
  const email = String(b.email || '').trim().toLowerCase();
  const full_name = String(b.full_name || '').trim();
  const user_type = b.user_type === 'admin' ? 'admin' : b.user_type === 'user' ? 'user' : null;
  const office_code = user_type === 'admin' ? null : String(b.office_code || '');
  const password = b.password ? String(b.password) : '';
  if (!full_name) return { error: 'Enter the name.' };
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: 'Enter a valid email.' };
  if (!user_type) return { error: 'Pick the user type.' };
  if (user_type === 'user' && !OFFICE_CODES.includes(office_code!)) return { error: 'Pick the CENRO / office of this user.' };
  if (isNew || password) { const bad = passwordProblem(password); if (bad) return { error: bad }; }
  return { email, full_name, user_type, office_code, password, is_active: b.is_active !== false };
}
const dup = (e: unknown) => (e as { code?: string }).code === '23505'
  ? NextResponse.json({ error: 'Another account already uses this email.' }, { status: 409 }) : null;

// GET /api/users -> every account (admin only)
export async function GET(req: NextRequest) {
  const g = await requireUser(req, { admin: true }); if (g.error) return g.error;
  return NextResponse.json({ rows: await q(`${LIST} ORDER BY user_type, office_code NULLS FIRST, full_name`) });
}

// POST /api/users { full_name, email, password, user_type, office_code }
export async function POST(req: NextRequest) {
  const g = await requireUser(req, { admin: true }); if (g.error) return g.error;
  const v = clean(await req.json().catch(() => ({})), true);
  if ('error' in v) return NextResponse.json({ error: v.error }, { status: 400 });
  try {
    await q(`INSERT INTO users (email, full_name, password_hash, user_type, office_code, is_active)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [v.email, v.full_name, await hashPassword(v.password), v.user_type, v.office_code, v.is_active]);
    return NextResponse.json({ ok: true });
  } catch (e) { return dup(e) || NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}

// PUT /api/users { id, full_name, email, user_type, office_code, is_active, password? }
// A new password, a turned-off account or a changed type/office signs that person out.
export async function PUT(req: NextRequest) {
  const g = await requireUser(req, { admin: true }); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  const id = Number(b.id);
  const v = clean(b, false);
  if ('error' in v) return NextResponse.json({ error: v.error }, { status: 400 });
  if (id === g.user.id && (v.user_type !== 'admin' || !v.is_active))
    return NextResponse.json({ error: 'You cannot remove your own admin access or turn off your own account.' }, { status: 400 });
  try {
    const r = await q(
      `UPDATE users SET email = $2, full_name = $3, user_type = $4, office_code = $5, is_active = $6,
         password_hash = coalesce($7, password_hash),
         token_version = token_version + CASE WHEN $7::text IS NOT NULL OR NOT $6 OR user_type <> $4
                                                OR office_code IS DISTINCT FROM $5 THEN 1 ELSE 0 END,
         updated_at = now()
       WHERE id = $1 RETURNING id`,
      [id, v.email, v.full_name, v.user_type, v.office_code, v.is_active, v.password ? await hashPassword(v.password) : null]);
    if (!r.length) return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e) { return dup(e) || NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}

// DELETE /api/users?id=
export async function DELETE(req: NextRequest) {
  const g = await requireUser(req, { admin: true }); if (g.error) return g.error;
  const id = Number(req.nextUrl.searchParams.get('id'));
  if (id === g.user.id) return NextResponse.json({ error: 'You cannot delete your own account.' }, { status: 400 });
  await q(`DELETE FROM users WHERE id = $1`, [id]);
  return NextResponse.json({ ok: true });
}
