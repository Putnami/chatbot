import { loader } from '@putnami/web';
import { auth } from '@/lib/auth';

// The server reads of the chat layout: the session and the sidebar cookie.
export default loader(async (ctx) => {
  const session = await auth();
  const cookie = ctx.req.headers.get('cookie') ?? '';
  const sidebarState = /(?:^|;\s*)sidebar_state=([^;]*)/.exec(cookie)?.[1];
  return { isCollapsed: sidebarState !== 'true', user: session?.user ?? null };
});
