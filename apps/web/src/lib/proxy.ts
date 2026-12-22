import { type HttpMiddleware, HttpResponse, redirect } from '@putnami/application';
import { auth } from '@/lib/auth';
import { guestRegex } from './constants';

// The Next.js matcher: every page and API path, but not the framework's own
// paths (client bundles, /_storage/*, .data requests) nor static files.
function matches(pathname: string): boolean {
  if (pathname.startsWith('/_')) {
    return false;
  }
  const last = pathname.split('/').pop() ?? '';
  return !last.includes('.');
}

export const proxy: HttpMiddleware = async (ctx, next) => {
  const { pathname } = new URL(ctx.req.url);

  if (pathname.startsWith('/ping')) {
    return new HttpResponse('pong', { status: 200 });
  }

  if (pathname.startsWith('/api/auth') || !matches(pathname)) {
    return next();
  }

  const session = await auth();

  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

  if (!session) {
    const redirectUrl = encodeURIComponent(pathname);
    return redirect(`${base}/api/auth/guest?redirectUrl=${redirectUrl}`, 307);
  }

  const isGuest = guestRegex.test(session.user.email ?? '');

  if (!isGuest && ['/login', '/register'].includes(pathname)) {
    return redirect(`${base}/`, 307);
  }

  return next();
};
