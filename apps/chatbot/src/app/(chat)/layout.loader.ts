import { loader } from "@putnami/web";
import { readCookie } from "@/lib/auth/session";

// Was read in the (chat) layout, a server component: `cookies()` of
// next/headers for the sidebar state.
export default loader((ctx) => ({
  sidebarOpen:
    readCookie(ctx.req.headers.get("cookie"), "sidebar_state") === "true",
}));
