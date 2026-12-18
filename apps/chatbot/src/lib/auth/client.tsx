"use client";

import { useRevalidator } from "@putnami/web";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import type { SessionUser } from "./index";

type SessionContextValue = {
  data: { user: SessionUser } | null;
  status: "authenticated" | "unauthenticated" | "loading";
  update: () => void;
};

const SessionContext = createContext<SessionContextValue | null>(null);

/** Replaces next-auth/react's SessionProvider: the session the root layout loaded. */
export function SessionProvider({
  children,
  user,
}: {
  children: ReactNode;
  user: SessionUser | null;
}) {
  const revalidator = useRevalidator();
  const value = useMemo<SessionContextValue>(
    () => ({
      data: user ? { user } : null,
      status: user ? "authenticated" : "unauthenticated",
      update: () => revalidator.revalidate(),
    }),
    [user, revalidator]
  );
  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error("useSession must be used within SessionProvider");
  }
  return value;
}

/** next-auth/react's signOut: ends the session, then loads `redirectTo`. */
export async function signOut({
  redirectTo = "/",
}: {
  redirectTo?: string;
} = {}) {
  await fetch("/api/auth/signout", { method: "POST" });
  window.location.href = redirectTo;
}
