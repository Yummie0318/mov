'use client';
import { useEffect, useRef, useState } from 'react';
import type { SyncStatus } from '@/lib/sync';
import { api } from '@/lib/client';

/**
 * Live status of the n8n Drive indexer, shared by every page.
 * - checks every 5 s while the tab is visible (every 30 s when hidden)
 * - checks again right away when you come back to the tab or window
 * - calls onFinished once when a run that was in progress is done
 */
export function useSyncStatus(onFinished?: (st: SyncStatus) => void): SyncStatus | null {
  const [sync, setSync] = useState<SyncStatus | null>(null);
  const was = useRef(false);
  const cb = useRef(onFinished);
  useEffect(() => { cb.current = onFinished; });

  useEffect(() => {
    let stop = false, busy = false, timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (busy) return;
      busy = true; clearTimeout(timer);
      try {
        const st: SyncStatus = await api('/api/sync');
        if (stop) return;
        setSync(st);
        if (was.current && !st.running) cb.current?.(st);
        was.current = !!st.running;
      } catch { /* keep the last known status */ }
      finally { busy = false; }
      if (!stop) timer = setTimeout(tick, document.hidden ? 30000 : 5000);
    };
    const wake = () => { if (!document.hidden) tick(); };
    tick();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); window.removeEventListener('focus', wake); };
  }, []);

  return sync;
}