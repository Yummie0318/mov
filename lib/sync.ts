import { q } from './db';

export type SyncStatus = {
  /** set while the n8n "MOV Drive Indexer" is in the middle of a run */
  running: { started_at: string | null } | null;
  lastRun: { finished_at: string; cag_files: number; unparsed_files: number } | null;
};

// A run that never finished (workflow failed) must not block uploads forever.
const STALE_AFTER = '60 minutes';
// Ignore unfinished rows older than the last successful run.
const AFTER_LAST_OK = `id > coalesce((SELECT max(id) FROM sync_runs WHERE kind = 'drive' AND status = 'ok'), 0)`;

export async function syncStatus(): Promise<SyncStatus> {
  const [lastRun] = await q(`SELECT finished_at, cag_files, unparsed_files FROM sync_runs
                             WHERE kind = 'drive' AND status = 'ok' ORDER BY id DESC LIMIT 1`);
  let running: SyncStatus['running'] = null;
  try {
    const [r] = await q(`SELECT started_at FROM sync_runs
                         WHERE kind = 'drive' AND finished_at IS NULL AND ${AFTER_LAST_OK}
                           AND started_at > now() - interval '${STALE_AFTER}'
                         ORDER BY id DESC LIMIT 1`);
    running = r ? { started_at: r.started_at } : null;
  } catch {
    // sync_runs has no started_at column: fall back to "unfinished row exists"
    const [r] = await q(`SELECT id FROM sync_runs
                         WHERE kind = 'drive' AND finished_at IS NULL AND ${AFTER_LAST_OK}
                         ORDER BY id DESC LIMIT 1`);
    running = r ? { started_at: null } : null;
  }
  return { running, lastRun: lastRun || null };
}