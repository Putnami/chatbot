import { Lang, layout, Meta, Outlet, Title, useLoaderData } from "@putnami/web";
import { useEffect, useState } from "react";
import { AuthLayout } from "@/components/shells/auth-layout";
import { ChatLayout } from "@/components/shells/chat-layout";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SessionProvider } from "@/lib/auth/client";
import { usePathname } from "@/lib/compat/navigation";
import type { Session } from "@/lib/auth/types";

import "./globals.css";

const AUTH_PAGES = new Set(["/login", "/register"]);
const SETTLE_DELAY_MS = 200;

const LIGHT_THEME_COLOR = "hsl(0 0% 100%)";
const DARK_THEME_COLOR = "hsl(240deg 10% 3.92%)";

/** Keeps <meta name="theme-color"> in step with the theme's class on <html>. */
function ThemeColor() {
  useEffect(() => {
    const html = document.documentElement;
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      document.head.appendChild(meta);
    }
    const update = () => {
      const isDark = html.classList.contains("dark");
      meta?.setAttribute(
        "content",
        isDark ? DARK_THEME_COLOR : LIGHT_THEME_COLOR
      );
    };
    const observer = new MutationObserver(update);
    observer.observe(html, { attributeFilter: ["class"], attributes: true });
    update();
    return () => observer.disconnect();
  }, []);
  return null;
}

export default layout().render(function RootLayout() {
  const { isCollapsed, session } = useLoaderData<{
    isCollapsed: boolean;
    session: Session | null;
  }>();
  const pathname = usePathname();
  // The router of Putnami imports the page module after the load event, so
  // the server HTML would show controls that do not answer yet: the pages
  // show once hydrated, as the Next.js app's did by the time it loaded.
  const [hydrated, setHydrated] = useState(false);
  // The chat input focuses itself 100 ms after it mounts, which closes an
  // open popover: the page takes pointer events once that has happened.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    setHydrated(true);
    const timer = setTimeout(() => setSettled(true), SETTLE_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
  // Putnami keys a layout by its URL path, so the (auth) and (chat) group
  // layouts of Next.js would both sit on "/": the root layout picks the shell.
  const isAuthPage = AUTH_PAGES.has(pathname);

  return (
    <>
      <Lang>en</Lang>
      <Title>Next.js Chatbot Template</Title>
      <Meta
        content="Next.js chatbot template using the AI SDK."
        name="description"
      />
      <Meta
        content="width=device-width, initial-scale=1, maximum-scale=1"
        name="viewport"
      />
      <Meta content="/opengraph-image.png" property="og:image" />
      <Meta content="/twitter-image.png" name="twitter:image" />
      <ThemeColor />
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        disableTransitionOnChange
        enableSystem
      >
        <SessionProvider session={session}>
          <TooltipProvider>
            <div
              className="antialiased"
              style={
                hydrated
                  ? settled
                    ? undefined
                    : { pointerEvents: "none" }
                  : { visibility: "hidden" }
              }
            >
              {isAuthPage ? (
                <AuthLayout>
                  <Outlet />
                </AuthLayout>
              ) : hydrated ? (
                <ChatLayout
                  isCollapsed={isCollapsed}
                  user={session?.user ?? null}
                >
                  <Outlet />
                </ChatLayout>
              ) : (
                // The static shell the Next.js app served first (the fallback
                // of its Suspense boundary, cacheComponents on), its chat
                // streamed in after: the chat mounts once hydrated.
                <div className="flex h-dvh bg-sidebar" />
              )}
            </div>
          </TooltipProvider>
        </SessionProvider>
      </ThemeProvider>
    </>
  );
});
