import { randomBytes, scrypt as _scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import { NextRequest, NextResponse } from 'next/server';
import { q } from './db';
import { COOKIE, MAX_AGE, readSession, signSession } from './session';
import { OFFICE_NAMES } from './text';

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export type UserType = 'admin' | 'user';
export type User = {
  id: number; email: string; full_name: string; user_type: UserType;
  office_code: string | null; is_active: boolean; token_version: number;
};
/** What the browser gets to know about the signed-in person. */
export type Me = { id: number; email: string; name: string; type: UserType; office: string | null; officeName: string | null };

export const OFFICE_CODES = Object.keys(OFFICE_NAMES);
export const isAdmin = (u: User) => u.user_type === 'admin';
/** Office whose rows this person may see; null = every office (PENRO admin). */
export const scopeOf = (u: User): string | null => isAdmin(u) ? null : u.office_code;
export const toMe = (u: User): Me => ({
  id: u.id, email: u.email, name: u.full_name, type: u.user_type,
  office: u.office_code, officeName: u.office_code ? OFFICE_NAMES[u.office_code] || u.office_code : null,
});

// ---------- passwords (scrypt, salted) ----------
export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const h = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString('base64')}$${h.toString('base64')}`;
}
export async function checkPassword(pw: string, stored: string): Promise<boolean> {
  const [alg, s, h] = (stored || '').split('$');
  if (alg !== 'scrypt' || !s || !h) return false;
  const want = Buffer.from(h, 'base64');
  const got = await scrypt(pw, Buffer.from(s, 'base64'), want.length);
  return got.length === want.length && timingSafeEqual(got, want);
}
export const passwordProblem = (pw: unknown) =>
  typeof pw !== 'string' || pw.length < 8 ? 'Password must have at least 8 characters.' : null;

// ---------- table (created once, same as db/04_users.sql) ----------
let ready: Promise<void> | null = null;
export function ensureUsers() {
  return ready ??= (async () => {
    await q(`CREATE TABLE IF NOT EXISTS users (
      id serial PRIMARY KEY, email text NOT NULL, full_name text NOT NULL, password_hash text NOT NULL,
      user_type text NOT NULL CHECK (user_type IN ('admin', 'user')),
      office_code text CHECK (office_code IN ('PCAG', 'CALC', 'CAPA', 'CSOL', 'CSMI', 'STUG')),
      is_active boolean NOT NULL DEFAULT true, token_version integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
      last_login_at timestamptz,
      CONSTRAINT users_office_required CHECK (user_type = 'admin' OR office_code IS NOT NULL))`);
    await q(`CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (lower(email))`);
  })().catch(e => { ready = null; throw e; });
}

const COLS = 'id, email, full_name, user_type, office_code, is_active, token_version';

// ---------- session ----------
export async function currentUser(req: NextRequest): Promise<User | null> {
  const s = await readSession(req.cookies.get(COOKIE)?.value);
  if (!s) return null;
  await ensureUsers();
  const [u] = await q<User>(`SELECT ${COLS} FROM users WHERE id = $1`, [s.uid]);
  return u && u.is_active && u.token_version === s.ver ? u : null;
}

export async function setSessionCookie(res: NextResponse, req: NextRequest, u: User) {
  res.cookies.set(COOKIE, await signSession(u.id, u.token_version), {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: MAX_AGE,
    secure: req.nextUrl.protocol === 'https:',          // plain http on the office network still works
  });
}
export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
}

type Guard = { user: User; error?: never } | { user?: never; error: NextResponse };
/** In an API route:  const g = await requireUser(req); if (g.error) return g.error; */
export async function requireUser(req: NextRequest, opts: { admin?: boolean } = {}): Promise<Guard> {
  let user: User | null;
  try { user = await currentUser(req); }
  catch (e) { return { error: NextResponse.json({ error: (e as Error).message }, { status: 500 }) }; }
  if (!user) return { error: NextResponse.json({ error: 'Please sign in again.' }, { status: 401 }) };
  if (opts.admin && !isAdmin(user)) return { error: NextResponse.json({ error: 'Only the PENRO admin can do this.' }, { status: 403 }) };
  return { user };
}

/** A CENRO user may only touch rows of their own office. */
export function officeAllowed(u: User, office: string | null | undefined) {
  return isAdmin(u) || (!!office && office === u.office_code);
}
