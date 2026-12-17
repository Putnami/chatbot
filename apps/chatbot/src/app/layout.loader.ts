import { loader } from "@putnami/web";
import { auth } from "@/lib/auth/server";

function cookie(header: string | null, name: string) {
  return header
    ?.split(";")
    .map((part) => part.trim().split("="))
    .find(([key]) => key === name)?.[1];
}

/**
 * The data of the root layout and of the (chat) shell: the session, which
 * next-auth's SessionProvider fetched, and the sidebar state cookie.
 */
export default loader(async (ctx) => {
  const session = await auth();
  const sidebarState = cookie(ctx.req.headers.get("cookie"), "sidebar_state");
  return { isCollapsed: sidebarState !== "true", session };
});
