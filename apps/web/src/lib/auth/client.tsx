'use client';

// Client side of the app's auth, in place of next-auth/react: the root
// layout's loader feeds the session, so it is there at the first render.
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session, User } from './index';

type SessionValue = {
  data: Session | null;
  status: 'authenticated' | 'unauthenticated' | 'loading';
  update: () => Promise<Session | null>;
};

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ user, children }: { user: User | null; children: ReactNode }) {
  const [current, setCurrent] = useState<User | null>(user);

  useEffect(() => {
    setCurrent(user);
  }, [user]);

  const update = useCallback(async () => {
    const response = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/api/auth/session`);
    const session = (await response.json()) as Session | null;
    setCurrent(session?.user ?? null);
    return session;
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      data: current ? { user: current } : null,
      status: current ? 'authenticated' : 'unauthenticated',
      update,
    }),
    [current, update],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error('useSession must be used inside SessionProvider');
  }
  return value;
}

export async function signOut({ redirectTo = '/' }: { redirectTo?: string } = {}) {
  await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/api/auth/signout`, { method: 'POST' });
  window.location.href = redirectTo;
}
