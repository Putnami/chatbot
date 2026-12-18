import {
  type HttpMiddleware,
  HttpResponse,
  redirect,
} from "@putnami/application";
import { guestRegex } from "@/lib/constants";
import { auth } from "./index";

const AUTH_PAGES = new Set(["/login", "/register"]);

/** Paths the former Next.js middleware (proxy.ts) guarded with a guest session. */
function isGuarded(pathname: string) {
  if (pathname.endsWith(".data")) {
    return false;
  }
  return (
    pathname === "/" ||
    pathname.startsWith("/chat/") ||
    AUTH_PAGES.has(pathname) ||
    (pathname.startsWith("/api/") && !pathname.startsWith("/api/auth"))
  );
}

export const guestSessionMiddleware: HttpMiddleware = async (ctx, next) => {
  const { pathname } = new URL(ctx.req.url);

  if (pathname.startsWith("/ping")) {
    return new HttpResponse("pong", { status: 200 });
  }

  if (!isGuarded(pathname)) {
    return next();
  }

  const session = await auth();

  if (!session) {
    return redirect(
      `/api/auth/guest?redirectUrl=${encodeURIComponent(pathname)}`
    );
  }

  const isGuest = guestRegex.test(session.user.email ?? "");

  if (!isGuest && AUTH_PAGES.has(pathname)) {
    return redirect("/");
  }

  return next();
};
