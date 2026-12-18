import { useLocation, useNavigate } from "@putnami/web";
import { useMemo, useSyncExternalStore } from "react";

// `next/navigation` on the router of @putnami/web.
//
// The app changes the URL with `window.history.pushState`/`replaceState`
// (new chat to /chat/:id) and expects `usePathname()` to follow, as Next.js
// does by patching the History API. The same is done here.

const HISTORY_EVENT = "chatbot:history";
let patched = false;

function patchHistory() {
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

function subscribe(onChange: () => void) {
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
      push: (href: string) => {
        navigate(href);
      },
      // Next.js re-renders the server components and re-runs the middleware
      // (which may redirect); a reload is the faithful equivalent.
      refresh: () => {
        window.location.reload();
      },
      replace: (href: string) => {
        navigate(href, { replace: true });
      },
    }),
    [navigate]
  );
}
