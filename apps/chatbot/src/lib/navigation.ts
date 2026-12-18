"use client";

import { useLocation, useNavigate } from "@putnami/web";
import { useCallback, useEffect, useMemo, useState } from "react";

// The app moves between "/" and "/chat/:id" with history.pushState and
// replaceState, without a router navigation (the chat lives in the layout,
// the pages render nothing). next/navigation saw those calls; the Putnami
// router does not, so this module announces them.
const HISTORY_EVENT = "app:historychange";

if (typeof window !== "undefined" && !("__appHistoryPatched" in window)) {
  (window as unknown as Record<string, unknown>).__appHistoryPatched = true;
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method].bind(window.history);
    window.history[method] = (...args: Parameters<History["pushState"]>) => {
      original(...args);
      window.dispatchEvent(new Event(HISTORY_EVENT));
    };
  }
}

/** next/navigation's usePathname: the path of the address bar. */
export function usePathname(): string {
  const location = useLocation();
  const [pathname, setPathname] = useState(location.pathname);

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-read the address bar after each router navigation
  useEffect(() => {
    setPathname(window.location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    const update = () => setPathname(window.location.pathname);
    window.addEventListener(HISTORY_EVENT, update);
    window.addEventListener("popstate", update);
    return () => {
      window.removeEventListener(HISTORY_EVENT, update);
      window.removeEventListener("popstate", update);
    };
  }, []);

  return pathname;
}

/** next/navigation's useRouter, on the Putnami router. */
export function useRouter() {
  const navigate = useNavigate();
  const location = useLocation();

  const go = useCallback(
    (url: string, replace: boolean) => {
      // The router believes it is still where the last router navigation
      // left it; when only the address bar moved, move it back by hand.
      if (location.pathname === url && window.location.pathname !== url) {
        window.history[replace ? "replaceState" : "pushState"]({}, "", url);
        return;
      }
      navigate(url, { replace });
    },
    [location.pathname, navigate]
  );

  return useMemo(
    () => ({
      push: (url: string) => go(url, false),
      // next/navigation's refresh re-rendered the page on the server, through
      // the middleware: reload it, so a signed-in visitor on /login is sent home.
      refresh: () => window.location.reload(),
      replace: (url: string) => go(url, true),
    }),
    [go]
  );
}
