'use client';
import { createContext, useContext } from 'react';
import type { Me } from '@/lib/auth';

/** The signed-in person. The shell loads it once; every page reads it with useMe(). */
export const MeContext = createContext<Me | null>(null);

export function useMe(): Me {
  const me = useContext(MeContext);
  if (!me) throw new Error('useMe() is used outside the signed-in app');
  return me;
}

/** Office tabs this person may open: every tab for the PENRO admin, only their own for a CENRO user. */
export function allowedTabs<T extends { code: string }>(me: Me, tabs: T[]): T[] {
  return me.type === 'admin' ? tabs : tabs.filter(t => t.code === me.office);
}
