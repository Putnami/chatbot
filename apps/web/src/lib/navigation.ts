// The hooks of next/navigation the app uses, over the router of
// @putnami/web.
import { useLocation, useNavigate, useParams as useRouteParams, useRevalidator } from "@putnami/web";
import { useMemo } from "react";

export type AppRouter = {
  push(href: string, options?: { scroll?: boolean }): void;
  replace(href: string, options?: { scroll?: boolean }): void;
  back(): void;
  forward(): void;
  refresh(): void;
  prefetch(href: string): void;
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
      void navigate(href, { replace, preventScrollReset: !scroll });
    };
    return {
      push: (href, options) => go(href, false, options?.scroll),
      replace: (href, options) => go(href, true, options?.scroll),
      back: () => {
        void navigate(-1);
      },
      forward: () => {
        void navigate(1);
      },
      refresh: () => {
        void revalidator.revalidate();
      },
      prefetch: () => undefined,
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
