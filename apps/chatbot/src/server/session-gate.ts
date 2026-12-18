// The middleware of the Next.js app (proxy.ts): answers /ping, sends a
// request without a session to the guest sign-in, and a signed-in user away
// from the login and register pages.
import { HttpResponse, type HttpMiddleware } from "@putnami/application";
import { auth } from "@/lib/auth/server";
import { guestRegex } from "@/lib/constants";
import { CONTENT_SECURITY_POLICY } from "./csp";

/**
 * Replaces the page CSP of the React plugin, which neither `http()` nor
 * `react()` options can change (`react({ securityHeaders })` is all or
 * nothing), and keeps the other hardened headers.
 */
async function withAppCsp(response: Promise<HttpResponse | undefined>) {
  const res = await response;
  if (res?.getHeader("content-type")?.includes("text/html")) {
    res.setHeader("Content-Security-Policy", CONTENT_SECURITY_POLICY);
  }
  return res;
}

const GATED_PAGE = /^\/$|^\/login$|^\/register$|^\/chat\/[^/]+$/;

function redirect(location: string) {
  return new HttpResponse(undefined, { headers: { location }, status: 307 });
}

export const sessionGate: HttpMiddleware = async (ctx, next) => {
  const { pathname } = new URL(ctx.req.url);

  if (pathname.startsWith("/ping")) {
    return new HttpResponse("pong", {
      headers: { "content-type": "text/plain" },
      status: 200,
    });
  }

  // Attachments are public, as their Vercel Blob URLs were.
  const isAttachment =
    ctx.req.method === "GET" && /^\/api\/files\/[^/]+$/.test(pathname);
  if (pathname.startsWith("/api/auth") || isAttachment) {
    return next();
  }

  const gated = pathname.startsWith("/api/") || GATED_PAGE.test(pathname);
  if (!gated) {
    return withAppCsp(next());
  }

  const session = await auth();

  if (!session) {
    const redirectUrl = encodeURIComponent(pathname);
    return redirect(`/api/auth/guest?redirectUrl=${redirectUrl}`);
  }

  const isGuest = guestRegex.test(session.user.email ?? "");

  if (!isGuest && ["/login", "/register"].includes(pathname)) {
    return redirect("/");
  }

  return withAppCsp(next());
};
