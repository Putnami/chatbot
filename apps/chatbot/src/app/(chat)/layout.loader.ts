import { loader } from "@putnami/web";

// next/headers cookies(): the sidebar state the sidebar stores in a cookie.
export default loader((ctx) => {
  const cookie = ctx.req.headers.get("cookie") ?? "";
  const sidebarState = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("sidebar_state="))
    ?.slice("sidebar_state=".length);
  return { isCollapsed: sidebarState !== "true" };
});
