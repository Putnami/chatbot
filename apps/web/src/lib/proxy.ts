// The Next.js middleware (proxy.ts) as an http() middleware: its matcher
// became isGuarded(), getToken() became auth().
import {
  type HttpMiddleware,
  HttpResponse,
  redirect,
} from "@putnami/application";
import { auth } from "@/lib/auth";
import { guestRegex } from "@/lib/constants";

function isFrameworkPath(pathname: string) {
  return (
    pathname.startsWith("/_") ||
    pathname.endsWith(".data") ||
    pathname.includes(".data?") ||
    /\.[a-z0-9]+$/i.test(pathname)
  );
}

export const proxy: HttpMiddleware = async (ctx, next) => {
  const { pathname } = new URL(ctx.req.url);

  if (pathname.startsWith("/ping")) {
    return new HttpResponse("pong", { status: 200 });
  }

  if (
    pathname.startsWith("/api/auth") ||
    // Uploaded files are public, as Vercel Blob URLs were.
    pathname.startsWith("/api/files/blob/") ||
    isFrameworkPath(pathname)
  ) {
    return next();
  }

  const session = await auth();

  if (!session) {
    const redirectUrl = encodeURIComponent(pathname);
    return redirect(`/api/auth/guest?redirectUrl=${redirectUrl}`, 307);
  }

  const isGuest = guestRegex.test(session.user.email ?? "");

  if (!isGuest && ["/login", "/register"].includes(pathname)) {
    return redirect("/", 307);
  }

  return next();
};
