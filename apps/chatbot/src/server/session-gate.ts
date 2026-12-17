// The middleware of the Next.js app (proxy.ts): answers /ping, sends a
// request without a session to the guest sign-in, and a signed-in user away
// from the login and register pages.
import { HttpResponse, type HttpMiddleware } from "@putnami/application";
import { auth } from "@/lib/auth/server";
import { guestRegex } from "@/lib/constants";

// The Next.js app sent no Content-Security-Policy. The policy the React
// plugin of Putnami sets blocks what the app loads: next-themes' inline
// script, Pyodide from jsDelivr, model logos from models.dev, data: fonts of
// KaTeX. This one allows them and keeps the rest of the default.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https: http:",
  "font-src 'self' data:",
  "connect-src 'self' https://cdn.jsdelivr.net",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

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

  if (pathname.startsWith("/api/auth")) {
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
