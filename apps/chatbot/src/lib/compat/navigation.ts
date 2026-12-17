"use client";
// `useRouter` and `usePathname` with the API of next/navigation, on the
// router of @putnami/web. Like Next.js, `usePathname` follows
// `window.history.pushState` and `replaceState` calls the app makes itself.
import { useLocation, useNavigate } from "@putnami/web";
import { useMemo, useSyncExternalStore } from "react";

const LOCATION_CHANGE = "app:locationchange";
let historyPatched = false;

function patchHistory() {
  if (historyPatched || typeof window === "undefined") {
    return;
  }
  historyPatched = true;
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method].bind(window.history);
    window.history[method] = (...args: Parameters<History["pushState"]>) => {
      original(...args);
      window.dispatchEvent(new Event(LOCATION_CHANGE));
    };
  }
}

function subscribe(onChange: () => void) {
  patchHistory();
  window.addEventListener("popstate", onChange);
  window.addEventListener(LOCATION_CHANGE, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(LOCATION_CHANGE, onChange);
  };
}

export function usePathname(): string {
  const location = useLocation();
  return useSyncExternalStore(
    subscribe,
    () => window.location.pathname,
    () => location.pathname
  );
}

export function useRouter() {
  const navigate = useNavigate();
  return useMemo(
    () => ({
      back: () => window.history.back(),
      push: (href: string) => navigate(href),
      refresh: () => window.location.reload(),
      replace: (href: string) => navigate(href, { replace: true }),
    }),
    [navigate]
  );
}
