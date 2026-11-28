import { NextRequest, NextResponse } from 'next/server';
import { COOKIE, readSession } from '@/lib/session';

// Every page and API needs a signed-in person, except the login page and the sign-in API.
// (Each API also checks the account in the database: active, user type and office.)
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const ok = await readSession(req.cookies.get(COOKIE)?.value);
  if (pathname === '/login') {
    return ok ? NextResponse.redirect(new URL('/dashboard', req.url)) : NextResponse.next();
  }
  if (ok) return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  const url = new URL('/login', req.url);
  if (pathname !== '/') url.searchParams.set('next', pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!_next/|api/auth/|favicon\\.ico|.*\\.(?:png|jpg|svg|ico|webp|woff2?)$).*)'],
};
