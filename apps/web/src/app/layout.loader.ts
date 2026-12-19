import { loader } from "@putnami/web";
import { auth } from "@/lib/auth";

function readCookie(header: string | null, name: string) {
  for (const part of (header ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return undefined;
}

export default loader(async (ctx) => {
  const session = await auth();
  // From the (chat) group layout: the sidebar state cookie.
  const isCollapsed =
    readCookie(ctx.req.headers.get("cookie"), "sidebar_state") !== "true";
  return { isCollapsed, user: session?.user ?? null };
});
