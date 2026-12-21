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

export type { User } from "./index";

type SessionData = { user: User } | null;

type SessionContextValue = {
  data: SessionData;
  status: "authenticated" | "unauthenticated" | "loading";
  update: () => Promise<SessionData>;
};

const SessionContext = createContext<SessionContextValue>({
  data: null,
  status: "unauthenticated",
  update: () => Promise.resolve(null),
});

/** Replaces next-auth's SessionProvider: the root layout's loader feeds it. */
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

  const update = useCallback(async (): Promise<SessionData> => {
    const response = await fetch("/api/auth/session", {
      credentials: "same-origin",
    });
    const json = (await response.json()) as { user?: User };
    setCurrent(json.user ?? null);
    return json.user ? { user: json.user } : null;
  }, []);

  const value = useMemo<SessionContextValue>(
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

export function useSession(): SessionContextValue {
  return useContext(SessionContext);
}

export async function signOut({
  redirectTo = "/",
}: {
  redirectTo?: string;
} = {}): Promise<void> {
  await fetch("/api/auth/signout", {
    credentials: "same-origin",
    method: "POST",
  });
  window.location.assign(redirectTo);
}
