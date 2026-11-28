import { Pool } from 'pg';

// One connection pool for the whole server. The password stays here, on the server.
function makePool() {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.');
  const url = new URL(raw);
  const mode = url.searchParams.get('sslmode');
  url.searchParams.delete('sslmode');
  url.searchParams.delete('channel_binding');
  const ssl = mode && mode !== 'disable' ? { rejectUnauthorized: true } : undefined;
  return new Pool({ connectionString: url.toString(), ssl, max: 5 });
}

const g = globalThis as unknown as { _movPool?: Pool };
export function pool(): Pool {
  if (!g._movPool) g._movPool = makePool();
  return g._movPool;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const r = await pool().query(text, params);
  return r.rows as T[];
}
