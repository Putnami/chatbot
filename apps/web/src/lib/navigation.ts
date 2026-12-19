// next/navigation over the router of @putnami/web.
import { useLocation, useNavigate, useRevalidator } from "@putnami/web";
import { useMemo, useSyncExternalStore } from "react";

// Putnami gap: the router does not follow history.pushState calls the app
// makes itself (Next.js did). Patch pushState and replaceState to emit an
// event, so usePathname() follows them.
const LOCATION_EVENT = "app:locationchange";
let historyPatched = false;

function patchHistory() {
  if (historyPatched || typeof window === "undefined") {
    return;
  }
  historyPatched = true;
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method];
    window.history[method] = function patched(
      this: History,
      ...args: Parameters<History["pushState"]>
    ) {
      const result = original.apply(this, args);
      window.dispatchEvent(new Event(LOCATION_EVENT));
      return result;
    };
  }
}

function subscribe(onChange: () => void) {
  patchHistory();
  window.addEventListener(LOCATION_EVENT, onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener(LOCATION_EVENT, onChange);
    window.removeEventListener("popstate", onChange);
  };
}

patchHistory();

export function usePathname() {
  const location = useLocation();
  return useSyncExternalStore(
    subscribe,
    () => window.location.pathname,
    () => location.pathname
  );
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
