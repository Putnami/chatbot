import {
  type HttpMiddleware,
  HttpResponse,
  redirect,
} from "@putnami/application";
import { auth } from "@/lib/auth";
import { guestRegex } from "@/lib/constants";

// The middleware of proxy.ts. Its matcher covered every path but Next.js's
// own assets; this one leaves out the framework's assets, the storage
// server, client-navigation data requests and files with an extension.
function isGated(pathname: string): boolean {
  if (pathname.startsWith("/_") || pathname.endsWith(".data")) {
    return false;
  }
  const lastSegment = pathname.split("/").at(-1) ?? "";
  return !lastSegment.includes(".");
}

export const sessionGate: HttpMiddleware = async (ctx, next) => {
  const { pathname } = new URL(ctx.req.url);

  if (pathname.startsWith("/ping")) {
    return new HttpResponse("pong", { status: 200 });
  }

  if (pathname.startsWith("/api/auth") || !isGated(pathname)) {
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
