// The hooks of next/navigation the app uses, over the router of
// @putnami/web.
import {
  useLocation,
  useNavigate,
  useRevalidator,
  useParams as useRouteParams,
} from "@putnami/web";
import { useMemo } from "react";

export type AppRouter = {
  push: (href: string, options?: { scroll?: boolean }) => void;
  replace: (href: string, options?: { scroll?: boolean }) => void;
  back: () => void;
  forward: () => void;
  refresh: () => void;
  prefetch: (href: string) => void;
};

function isExternal(href: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//");
}

export function useRouter(): AppRouter {
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  return useMemo(() => {
    const go = (href: string, replace: boolean, scroll = true) => {
      if (isExternal(href)) {
        if (replace) {
          window.location.replace(href);
        } else {
          window.location.assign(href);
        }
        return;
      }
      Promise.resolve(
        navigate(href, { preventScrollReset: !scroll, replace })
      ).catch(() => undefined);
    };
    return {
      back: () => {
        Promise.resolve(navigate(-1)).catch(() => undefined);
      },
      forward: () => {
        Promise.resolve(navigate(1)).catch(() => undefined);
      },
      prefetch: () => undefined,
      push: (href, options) => go(href, false, options?.scroll),
      refresh: () => {
        Promise.resolve(revalidator.revalidate()).catch(() => undefined);
      },
      replace: (href, options) => go(href, true, options?.scroll),
    };
  }, [navigate, revalidator]);
}

export function usePathname(): string {
  return useLocation().pathname;
}

export function useSearchParams(): URLSearchParams {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

export function useParams<T extends Record<string, string | undefined>>(): T {
  return useRouteParams() as T;
}
