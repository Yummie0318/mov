// Browser helpers
export const who = () => { try { return localStorage.getItem('mov_user') || null; } catch { return null; } };

export async function api(url: string, method = 'GET', body?: unknown) {
  const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && typeof window !== 'undefined' && !url.startsWith('/api/auth/')) {
    window.location.href = '/login?next=' + encodeURIComponent(window.location.pathname);   // session ended
  }
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
}

export const fmt = (d?: string) => d ? new Date(d).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '';
