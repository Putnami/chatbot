import { loader } from "@putnami/web";
import { auth } from "@/lib/auth";

// The server reads of the Next.js layout: the session and the sidebar cookie.
export default loader(async (ctx) => {
  const session = await auth();
  const cookie = ctx.req.headers.get("cookie") ?? "";
  const sidebarState = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("sidebar_state="))
    ?.slice("sidebar_state=".length);
  return {
    isCollapsed: sidebarState !== "true",
    user: session?.user ?? null,
  };
});
