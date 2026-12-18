"use client";
// Client-side session, in place of next-auth/react: the root layout's loader
// hands the session to SessionProvider, `useSession()` reads it and
// `signOut()` ends it.
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import type { Session } from "./types";

type SessionContextValue = {
  data: Session | null;
  status: "authenticated" | "unauthenticated" | "loading";
  update: () => Promise<Session | null>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({
  children,
  session,
}: {
  children: ReactNode;
  session: Session | null;
}) {
  const [data, setData] = useState<Session | null>(session);

  const update = useCallback(async () => {
    const res = await fetch("/api/auth/session");
    const next = res.ok ? ((await res.json()) as Session | null) : null;
    setData(next?.user ? next : null);
    return next;
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      data,
      status: data ? "authenticated" : "unauthenticated",
      update,
    }),
    [data, update]
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used within SessionProvider");
  }
  return context;
}

export async function signOut({ redirectTo = "/" }: { redirectTo?: string }) {
  await fetch("/api/auth/signout", { method: "POST" });
  window.location.assign(redirectTo);
}
