import { useLocation, useNavigate, useRevalidator } from "@putnami/web";
import { useMemo, useSyncExternalStore } from "react";

// Replaces next/navigation over the router of @putnami/web.
//
// Gap: the Putnami router does not follow history.pushState and
// replaceState calls the app makes itself, which Next.js did. Patch both to
// emit an event, so usePathname() follows them.
const HISTORY_EVENT = "app:history-change";

let patched = false;

function patchHistory(): void {
  if (patched || typeof window === "undefined") {
    return;
  }
  patched = true;
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method].bind(window.history);
    window.history[method] = (...args: Parameters<History["pushState"]>) => {
      original(...args);
      window.dispatchEvent(new Event(HISTORY_EVENT));
    };
  }
}

function subscribe(onChange: () => void): () => void {
  patchHistory();
  window.addEventListener(HISTORY_EVENT, onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener(HISTORY_EVENT, onChange);
    window.removeEventListener("popstate", onChange);
  };
}

export function usePathname(): string {
  const location = useLocation();
  const windowPathname = useSyncExternalStore(
    subscribe,
    () => window.location.pathname,
    () => location.pathname
  );
  // The router's location changes on its own navigations; the window's on
  // the app's history calls. The window holds the latest of both.
  return typeof window === "undefined" ? location.pathname : windowPathname;
}

export function useRouter() {
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  return useMemo(
    () => ({
      back: () => window.history.back(),
      forward: () => window.history.forward(),
      prefetch: (_href: string) => undefined,
      push: (href: string) => {
        navigate(href);
      },
      refresh: () => {
        revalidator.revalidate();
      },
      replace: (href: string) => {
        navigate(href, { replace: true });
      },
    }),
    [navigate, revalidator]
  );
}
