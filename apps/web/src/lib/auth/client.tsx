// next-auth/react replaced: the session comes from the root layout's loader.
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { User } from "./index";

type SessionValue = {
  data: { user: User } | null;
  status: "authenticated" | "unauthenticated" | "loading";
  update: () => Promise<{ user: User } | null>;
};

const SessionContext = createContext<SessionValue | null>(null);

async function fetchSession(): Promise<{ user: User } | null> {
  const response = await fetch("/api/auth/session");
  if (!response.ok) {
    return null;
  }
  const body = (await response.json()) as { user: User | null };
  return body.user ? { user: body.user } : null;
}

export function SessionProvider({
  children,
  user,
}: {
  children: ReactNode;
  user: User | null;
}) {
  const [current, setCurrent] = useState<User | null>(user);

  useEffect(() => {
    setCurrent(user);
  }, [user]);

  const update = useCallback(async () => {
    const session = await fetchSession();
    setCurrent(session?.user ?? null);
    return session;
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      data: current ? { user: current } : null,
      status: current ? "authenticated" : "unauthenticated",
      update,
    }),
    [current, update]
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error("useSession must be used inside SessionProvider");
  }
  return value;
}

export async function signOut({ redirectTo = "/" }: { redirectTo?: string }) {
  await fetch("/api/auth/signout", { method: "POST" });
  window.location.href = redirectTo;
}
