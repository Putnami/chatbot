import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import type { Session } from "./types";

// Client side of the session (was `next-auth/react`): the root layout's
// loader hands the session in, `update()` reads it again from the server.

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
  const [current, setCurrent] = useState(session);
  if (current !== session) {
    setCurrent(session);
    setData(session);
  }

  const update = useCallback(async () => {
    const response = await fetch("/api/auth/session");
    const body = (await response.json()) as Session | Record<string, never>;
    const next = "user" in body ? (body as Session) : null;
    setData(next);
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
  await fetch("/api/auth/logout", { method: "POST" });
  window.location.href = redirectTo;
}
