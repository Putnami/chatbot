"use client";

// The client side of the cookie session, in place of next-auth/react: the
// root layout's loader feeds the provider, so the session is there at the
// first render.
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import type { Session, SessionUser } from "./index";

type SessionStatus = "authenticated" | "unauthenticated" | "loading";

type SessionContextValue = {
  data: Session | null;
  status: SessionStatus;
  update: () => Promise<Session | null>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({
  children,
  user,
}: {
  children: ReactNode;
  user: SessionUser | null;
}) {
  const [data, setData] = useState<Session | null>(user ? { user } : null);
  const [lastUser, setLastUser] = useState(user);

  // A new user from the loader (after a revalidation) replaces the state.
  if (user !== lastUser) {
    setLastUser(user);
    setData(user ? { user } : null);
  }

  const update = useCallback(async () => {
    const response = await fetch("/api/auth/session");
    const session = (await response.json()) as Session | null;
    setData(session?.user ? session : null);
    return session;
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
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error("useSession must be used inside <SessionProvider>");
  }
  return value;
}

export async function signOut({
  redirectTo = "/",
}: {
  redirectTo?: string;
} = {}): Promise<void> {
  await fetch("/api/auth/signout", { method: "POST" });
  window.location.href = redirectTo;
}
