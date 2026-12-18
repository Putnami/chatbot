import { type HttpMiddleware, HttpResponse } from "@putnami/application";
import { guestRegex } from "@/lib/constants";
import { getSessionFromRequest } from "./session";

// Was `proxy.ts` (the Next.js middleware): every page and API call needs a
// session; a client without one is sent to the guest sign-in first, and a
// signed-in regular user is kept off /login and /register.

const PUBLIC_FILE = /\.[a-z0-9]+$/i;

function isFrameworkAsset(pathname: string) {
  return (
    pathname.startsWith("/_putnami") ||
    pathname.startsWith("/.putnami") ||
    pathname.startsWith("/__") ||
    (PUBLIC_FILE.test(pathname) && !pathname.startsWith("/api/"))
  );
}

// A middleware answers with an HttpResponse: a native Response returned here
// breaks the pipeline (endpoints may return one, middlewares may not).
function redirect(location: string) {
  return HttpResponse.redirect(location, 307);
}

export const sessionGuard: HttpMiddleware = (ctx, next) => {
  const request = ctx.req;
  const { pathname } = new URL(request.url);

  if (pathname.startsWith("/ping")) {
    return Promise.resolve(new HttpResponse("pong", { status: 200 }));
  }

  if (pathname.startsWith("/api/auth") || isFrameworkAsset(pathname)) {
    return next();
  }

  const session = getSessionFromRequest(request);

  if (!session) {
    const redirectUrl = encodeURIComponent(pathname);
    return Promise.resolve(
      redirect(`/api/auth/guest?redirectUrl=${redirectUrl}`)
    );
  }

  const isGuest = guestRegex.test(session.user.email ?? "");
  if (!isGuest && ["/login", "/register"].includes(pathname)) {
    return Promise.resolve(redirect("/"));
  }

  return next();
};
