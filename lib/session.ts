// Signed session cookie. Uses Web Crypto only, so it runs both in middleware (edge) and on the server.
// The cookie holds { uid, ver, exp } plus an HMAC signature; it cannot be edited in the browser.
// Who the person is (type, office, active) is always read again from the users table on the server.

export const COOKIE = 'mov_session';
export const MAX_AGE = 60 * 60 * 12;            // 12 hours

export type SessionData = { uid: number; ver: number; exp: number };

const enc = new TextEncoder();

function secret(): string {
  // AUTH_SECRET in .env.local is best. Without it the database URL (also secret, server-only) is used.
  const s = process.env.AUTH_SECRET || process.env.DATABASE_URL;
  if (!s) throw new Error('AUTH_SECRET (or DATABASE_URL) is not set in .env.local');
  return 'mov-session:' + s;
}

const b64url = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = ''; for (const c of u) s += String.fromCharCode(c);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64url = (s: string) => {
  const t = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(t, c => c.charCodeAt(0));
};

let keyP: Promise<CryptoKey> | null = null;
const key = () => keyP ??= crypto.subtle.importKey('raw', enc.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function signSession(uid: number, ver: number): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify({ uid, ver, exp: Math.floor(Date.now() / 1000) + MAX_AGE })));
  const sig = await crypto.subtle.sign('HMAC', await key(), enc.encode(body));
  return body + '.' + b64url(sig);
}

export async function readSession(token: string | undefined | null): Promise<SessionData | null> {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await key(), unb64url(sig), enc.encode(body));
    if (!ok) return null;
    const d = JSON.parse(new TextDecoder().decode(unb64url(body))) as SessionData;
    if (!Number.isInteger(d.uid) || !(d.exp > Date.now() / 1000)) return null;
    return d;
  } catch { return null; }
}
