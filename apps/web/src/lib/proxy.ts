import {
  type HttpMiddleware,
  HttpResponse,
  redirect,
} from "@putnami/application";
import { auth } from "@/lib/auth";
import { guestRegex } from "@/lib/constants";

// The paths the Next.js matcher selected: every path but the framework's own
// assets and a few static files.
function isMatched(pathname: string): boolean {
  if (
    pathname.startsWith("/_putnami") ||
    pathname.startsWith("/_storage/") ||
    pathname.endsWith(".data") ||
    pathname.includes("/__")
  ) {
    return false;
  }
  return (
    !/^\/(favicon\.ico|sitemap\.xml|robots\.txt)$/.test(pathname) &&
    !/\.(js|css|map|png|jpg|jpeg|svg|ico|woff2?|ttf|txt|json)$/.test(pathname)
  );
}

export const proxy: HttpMiddleware = async (ctx, next) => {
  const { pathname } = new URL(ctx.req.url);

  if (pathname.startsWith("/ping")) {
    return new HttpResponse("pong", { status: 200 });
  }

  if (pathname.startsWith("/api/auth") || !isMatched(pathname)) {
    return next();
  }

  const session = await auth();

  if (!session) {
    const redirectUrl = encodeURIComponent(pathname);
    redirect(`/api/auth/guest?redirectUrl=${redirectUrl}`, 307);
  }

  const isGuest = guestRegex.test(session.user.email ?? "");

  if (!isGuest && ["/login", "/register"].includes(pathname)) {
    redirect("/", 307);
  }

  return next();
};
